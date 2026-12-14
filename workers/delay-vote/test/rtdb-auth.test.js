import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { cleanupOldBuckets, handleRequest } from "../src/index.js";
import {
  DEFAULT_WORKER_UID,
  IDENTITY_TOOLKIT_AUDIENCE,
  resetRtdbAuthCache,
  signFirebaseCustomToken
} from "../src/rtdb-auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

function createMockEnv(overrides = {}) {
  return {
    RTDB_BASE_URL: "https://konju-c33df-default-rtdb.firebaseio.com",
    ALLOWED_ORIGINS: "https://toei-pass-navi.web.app,https://toei-pass-navi.firebaseapp.com",
    STATUS_CACHE_TTL_SEC: "60",
    VOTE_COOLDOWN_SEC: "1800",
    MIN_DELAY_THRESHOLD: "3",
    BUCKET_RETENTION_HOURS: "24",
    RATE_LIMIT_SALT: "test-secret-salt-2026",
    ...overrides
  };
}

function createMockCache(getNowMs) {
  const store = new Map();
  return {
    async match(req) {
      const key = typeof req === "string" ? req : req.url;
      const entry = store.get(key);
      if (!entry) return undefined;
      if (getNowMs() >= entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.response.clone();
    },
    async put(req, res) {
      const key = typeof req === "string" ? req : req.url;
      const cc = res.headers.get("Cache-Control") || "";
      const match = /max-age=(\d+)/.exec(cc);
      const maxAgeSec = match ? Number(match[1]) : 60;
      store.set(key, {
        expiresAt: getNowMs() + maxAgeSec * 1000,
        response: res.clone()
      });
    }
  };
}

function createMockCtx() {
  const pending = [];
  return {
    waitUntil(promise) {
      pending.push(Promise.resolve(promise));
    },
    async flush() {
      await Promise.all(pending);
    }
  };
}

function fromBase64Url(segment) {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (segment.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function createTestServiceAccountKey() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256"
    },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const bytes = new Uint8Array(pkcs8);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  const wrapped = b64.match(/.{1,64}/g).join("\n");
  const beginHeader = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
  const endFooter = ["-----END ", "PRIVATE KEY-----"].join("");
  const pem = `${beginHeader}\n${wrapped}\n${endFooter}`;
  return {
    publicKey: keyPair.publicKey,
    saJson: JSON.stringify({
      client_email: "toei-delay-vote-worker@example.com",
      private_key: pem
    })
  };
}

test("Firebase Custom Token RS256 signing + Identity Toolkit exchange caches ID token and retries once on 401", async () => {
  resetRtdbAuthCache();
  const { publicKey, saJson } = await createTestServiceAccountKey();
  let nowMs = Date.UTC(2026, 11, 14, 12, 0, 0);
  const mockCache = createMockCache(() => nowMs);
  const origCaches = globalThis.caches;
  const origFetch = globalThis.fetch;

  let exchangeCount = 0;
  let rtdbCallCount = 0;
  let forceFirstRtdb401 = false;
  const observedRtdbUrls = [];

  globalThis.caches = { default: mockCache };
  globalThis.fetch = async (url, init) => {
    const urlStr = String(url);
    if (urlStr.startsWith("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken")) {
      exchangeCount += 1;
      assert.equal(init?.method, "POST");
      const reqBody = JSON.parse(init?.body || "{}");
      assert.equal(reqBody.returnSecureToken, true);

      const [hSeg, pSeg, sSeg] = String(reqBody.token).split(".");
      const header = JSON.parse(new TextDecoder().decode(fromBase64Url(hSeg)));
      const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(pSeg)));
      assert.equal(header.alg, "RS256");
      assert.equal(payload.iss, "toei-delay-vote-worker@example.com");
      assert.equal(payload.sub, payload.iss);
      assert.equal(payload.aud, IDENTITY_TOOLKIT_AUDIENCE);
      assert.equal(payload.uid, DEFAULT_WORKER_UID);
      assert.equal(payload.exp - payload.iat, 3600);

      const verified = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        publicKey,
        fromBase64Url(sSeg),
        new TextEncoder().encode(`${hSeg}.${pSeg}`)
      );
      assert.equal(verified, true);

      return new Response(
        JSON.stringify({ idToken: `id-token-v${exchangeCount}`, expiresIn: "3600" }),
        { status: 200 }
      );
    }

    rtdbCallCount += 1;
    observedRtdbUrls.push(urlStr);
    if (forceFirstRtdb401 && rtdbCallCount === 1) {
      return new Response(JSON.stringify({ error: "Permission denied" }), { status: 401 });
    }
    if (urlStr.includes("shallow=true")) {
      return new Response(JSON.stringify({ "20261211_0000": true }), { status: 200 });
    }
    return new Response(JSON.stringify({ TOEI_OEDO: { delay: 4, normal: 0 } }), { status: 200 });
  };

  try {
    const env = createMockEnv({
      GCP_SA_KEY: saJson,
      FIREBASE_WEB_API_KEY: "test-web-api-key"
    });

    const voteRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.77" },
        body: JSON.stringify({ lineId: "TOEI_OEDO", status: "delay" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(voteRes.status, 200);
    assert.equal(exchangeCount, 1);
    assert.match(observedRtdbUrls[0], /\?auth=id-token-v1$/);

    const statusRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-status"),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(statusRes.status, 200);
    assert.equal(exchangeCount, 1);
    assert.match(observedRtdbUrls[1], /\?auth=id-token-v1$/);

    nowMs += 3400 * 1000;
    const cleanupRes = await cleanupOldBuckets(env, nowMs);
    assert.equal(cleanupRes.deleted, 1);
    assert.equal(exchangeCount, 2);
    assert.match(observedRtdbUrls[3], /delay_buckets\.json\?shallow=true&auth=id-token-v2$/);

    rtdbCallCount = 0;
    forceFirstRtdb401 = true;
    const retryRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.88" },
        body: JSON.stringify({ lineId: "JR_YAMANOTE", status: "delay" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(retryRes.status, 200);
    assert.equal(exchangeCount, 3);
    assert.match(observedRtdbUrls[observedRtdbUrls.length - 1], /\?auth=id-token-v3$/);
  } finally {
    resetRtdbAuthCache();
    globalThis.caches = origCaches;
    globalThis.fetch = origFetch;
  }
});

test("Fail-closed 503 when HTTPS RTDB auth is missing or misconfigured without leaking secrets", async () => {
  resetRtdbAuthCache();
  const { saJson } = await createTestServiceAccountKey();

  const missingAuthEnv = createMockEnv();
  const res1 = await handleRequest(
    new Request("https://delay-vote.example.workers.dev/api/v1/delay-status"),
    missingAuthEnv,
    createMockCtx()
  );
  assert.equal(res1.status, 503);
  assert.equal((await res1.json()).error, "rtdb_auth_unconfigured");

  const missingApiKeyEnv = createMockEnv({
    GCP_SA_KEY: saJson,
    FIREBASE_WEB_API_KEY: ""
  });
  const res2 = await handleRequest(
    new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.99" },
      body: JSON.stringify({ lineId: "TOEI_OEDO", status: "delay" })
    }),
    missingApiKeyEnv,
    createMockCtx()
  );
  assert.equal(res2.status, 503);
  const body2 = await res2.text();
  assert.equal(JSON.parse(body2).error, "rtdb_auth_misconfigured");
  assert.equal(body2.includes("private_key"), false);

  const malformedSaEnv = createMockEnv({
    GCP_SA_KEY: "{not-valid-json",
    FIREBASE_WEB_API_KEY: "secret-api-key-value"
  });
  const res3 = await handleRequest(
    new Request("https://delay-vote.example.workers.dev/api/v1/delay-status"),
    malformedSaEnv,
    createMockCtx()
  );
  assert.equal(res3.status, 503);
  const body3 = await res3.text();
  assert.equal(JSON.parse(body3).error, "rtdb_auth_misconfigured");
  assert.equal(body3.includes("secret-api-key-value"), false);

  const customJwt = await signFirebaseCustomToken({
    clientEmail: "worker@example.com",
    privateKey: JSON.parse(saJson).private_key,
    uid: "custom-uid",
    nowMs: 1_700_000_000_000
  });
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(customJwt.split(".")[1])));
  assert.equal(payload.uid, "custom-uid");
});

test("database.rules.json isolates googleSubs/users and restricts delay_buckets to worker uid", () => {
  const rulesPath = path.join(repoRoot, "database.rules.json");
  const rulesDoc = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
  assert.equal(rulesDoc.rules[".read"], false);
  assert.equal(rulesDoc.rules[".write"], false);
  assert.equal(rulesDoc.rules.googleSubs[".read"], false);
  assert.equal(rulesDoc.rules.googleSubs[".write"], false);
  assert.equal(rulesDoc.rules.users[".read"], false);
  assert.equal(rulesDoc.rules.users[".write"], false);
  assert.match(rulesDoc.rules.delay_buckets[".read"], /toei-delay-vote-worker/);
  assert.match(rulesDoc.rules.delay_buckets[".write"], /toei-delay-vote-worker/);
});
