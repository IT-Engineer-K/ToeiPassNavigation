const IDENTITY_TOOLKIT_AUDIENCE =
  "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";
const IDENTITY_TOOLKIT_EXCHANGE_ENDPOINT =
  "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken";
const DEFAULT_WORKER_UID = "toei-delay-vote-worker";
const CUSTOM_TOKEN_TTL_SEC = 3600;
const TOKEN_REFRESH_BUFFER_SEC = 300;
const MIN_CACHED_TOKEN_TTL_SEC = 60;

// Isolate-wide cache storing ONLY resolved string tokens (never in-flight Promises).
const tokenCache = new Map();

export class RtdbAuthConfigError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RtdbAuthConfigError";
    this.code = code;
  }
}

export function resetRtdbAuthCache() {
  tokenCache.clear();
}

function toBase64UrlBytes(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function toBase64UrlJson(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return toBase64UrlBytes(bytes);
}

function pemToDerArrayBuffer(pem) {
  const normalized = String(pem ?? "").replace(/\\n/g, "\n");
  const base64Body = normalized
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s+/g, "");
  if (!base64Body) {
    throw new RtdbAuthConfigError("rtdb_auth_misconfigured", "Service account private key is empty");
  }
  let binary;
  try {
    binary = atob(base64Body);
  } catch {
    throw new RtdbAuthConfigError("rtdb_auth_misconfigured", "Service account private key is invalid base64");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function parseServiceAccountCredentials(env) {
  const rawJson = String(env?.GCP_SA_KEY ?? env?.FIREBASE_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (rawJson) {
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new RtdbAuthConfigError("rtdb_auth_misconfigured", "Invalid GCP service account JSON");
    }
    const clientEmail = typeof parsed?.client_email === "string" ? parsed.client_email.trim() : "";
    const privateKey = typeof parsed?.private_key === "string" ? parsed.private_key.trim() : "";
    if (!clientEmail || !privateKey) {
      throw new RtdbAuthConfigError(
        "rtdb_auth_misconfigured",
        "GCP service account JSON missing client_email or private_key"
      );
    }
    return { clientEmail, privateKey };
  }

  const clientEmail = String(env?.GCP_SA_CLIENT_EMAIL ?? "").trim();
  const privateKey = String(env?.GCP_SA_PRIVATE_KEY ?? "").trim();
  if (clientEmail || privateKey) {
    if (!clientEmail || !privateKey) {
      throw new RtdbAuthConfigError(
        "rtdb_auth_misconfigured",
        "Both GCP_SA_CLIENT_EMAIL and GCP_SA_PRIVATE_KEY are required"
      );
    }
    return { clientEmail, privateKey };
  }

  return null;
}

function isLocalEmulatorBaseUrl(baseUrl) {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(String(baseUrl ?? "").trim());
}

async function computeCacheKey(clientEmail, workerUid, webApiKey) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${clientEmail}\n${workerUid}\n${webApiKey}`)
  );
  return toBase64UrlBytes(new Uint8Array(digest));
}

export async function signFirebaseCustomToken({
  clientEmail,
  privateKey,
  uid = DEFAULT_WORKER_UID,
  nowMs = Date.now()
}) {
  const nowSec = Math.floor(nowMs / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: clientEmail,
    sub: clientEmail,
    aud: IDENTITY_TOOLKIT_AUDIENCE,
    iat: nowSec,
    exp: nowSec + CUSTOM_TOKEN_TTL_SEC,
    uid
  };

  const signingInput = `${toBase64UrlJson(header)}.${toBase64UrlJson(payload)}`;
  const keyData = pemToDerArrayBuffer(privateKey);

  let cryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      keyData,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
  } catch {
    throw new RtdbAuthConfigError("rtdb_auth_misconfigured", "Failed to import service account private key");
  }

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  return `${signingInput}.${toBase64UrlBytes(new Uint8Array(signature))}`;
}

async function exchangeCustomTokenForIdToken({ customToken, webApiKey }) {
  const exchangeUrl = `${IDENTITY_TOOLKIT_EXCHANGE_ENDPOINT}?key=${encodeURIComponent(webApiKey)}`;
  let res;
  try {
    res = await fetch(exchangeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true })
    });
  } catch {
    throw new Error("Identity Toolkit token exchange network error");
  }

  if (!res.ok) {
    throw new Error(`Identity Toolkit token exchange failed with status ${res.status}`);
  }

  const payload = await res.json();
  const idToken = typeof payload?.idToken === "string" ? payload.idToken.trim() : "";
  if (!idToken) {
    throw new Error("Identity Toolkit response missing idToken");
  }

  const expiresInSec = Number.parseInt(String(payload?.expiresIn ?? "3600"), 10);
  const validSec = Number.isFinite(expiresInSec) && expiresInSec > 0 ? expiresInSec : 3600;
  return { idToken, expiresInSec: validSec };
}

export async function resolveRtdbAuthToken(env, nowMs = Date.now(), { forceRefresh = false } = {}) {
  const sa = parseServiceAccountCredentials(env);
  if (sa) {
    const webApiKey = String(env?.FIREBASE_WEB_API_KEY ?? "").trim();
    if (!webApiKey) {
      throw new RtdbAuthConfigError(
        "rtdb_auth_misconfigured",
        "FIREBASE_WEB_API_KEY is required for Firebase Custom Token exchange"
      );
    }

    const workerUid = String(env?.FIREBASE_WORKER_UID ?? "").trim() || DEFAULT_WORKER_UID;
    const cacheKey = await computeCacheKey(sa.clientEmail, workerUid, webApiKey);
    const cached = tokenCache.get(cacheKey);
    if (!forceRefresh && cached && nowMs < cached.expiresAtMs) {
      return { token: cached.token, cacheable: true, cacheKey };
    }

    const customToken = await signFirebaseCustomToken({
      clientEmail: sa.clientEmail,
      privateKey: sa.privateKey,
      uid: workerUid,
      nowMs
    });
    const { idToken, expiresInSec } = await exchangeCustomTokenForIdToken({ customToken, webApiKey });
    const effectiveTtlSec = Math.max(MIN_CACHED_TOKEN_TTL_SEC, expiresInSec - TOKEN_REFRESH_BUFFER_SEC);
    tokenCache.set(cacheKey, {
      token: idToken,
      expiresAtMs: nowMs + effectiveTtlSec * 1000
    });
    return { token: idToken, cacheable: true, cacheKey };
  }

  const legacyToken = String(env?.RTDB_AUTH_TOKEN ?? "").trim();
  if (legacyToken) {
    return { token: legacyToken, cacheable: false, cacheKey: null };
  }

  const baseUrl = String(env?.RTDB_BASE_URL ?? "").trim();
  if (isLocalEmulatorBaseUrl(baseUrl)) {
    return { token: "", cacheable: false, cacheKey: null };
  }

  throw new RtdbAuthConfigError(
    "rtdb_auth_unconfigured",
    "RTDB authentication credentials are not configured"
  );
}

export function buildRtdbRequestUrl(env, path, queryParams = {}, authToken = "") {
  const base = String(env?.RTDB_BASE_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new RtdbAuthConfigError("rtdb_unconfigured", "RTDB_BASE_URL is not configured");
  }

  const params = [];
  for (const [k, v] of Object.entries(queryParams || {})) {
    if (v !== undefined && v !== null && v !== "") {
      params.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
  }
  if (authToken) {
    params.push(`auth=${encodeURIComponent(authToken)}`);
  }

  const qs = params.length > 0 ? `?${params.join("&")}` : "";
  return `${base}${path}${qs}`;
}

export async function fetchRtdb(env, path, { queryParams = {}, init = {}, nowMs = Date.now() } = {}) {
  let authInfo = await resolveRtdbAuthToken(env, nowMs);
  let targetUrl = buildRtdbRequestUrl(env, path, queryParams, authInfo.token);
  let res;
  try {
    res = await fetch(targetUrl, init);
  } catch {
    throw new Error(`RTDB network error on ${path}`);
  }

  if (res.status === 401 && authInfo.cacheable) {
    if (authInfo.cacheKey) {
      tokenCache.delete(authInfo.cacheKey);
    }
    authInfo = await resolveRtdbAuthToken(env, nowMs, { forceRefresh: true });
    targetUrl = buildRtdbRequestUrl(env, path, queryParams, authInfo.token);
    try {
      res = await fetch(targetUrl, init);
    } catch {
      throw new Error(`RTDB network error on ${path}`);
    }
  }

  return res;
}

export { DEFAULT_WORKER_UID, IDENTITY_TOOLKIT_AUDIENCE };
