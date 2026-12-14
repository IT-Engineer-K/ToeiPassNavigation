import { ALLOWED_LINE_IDS } from "./allowed-lines.js";
import {
  RtdbAuthConfigError,
  fetchRtdb,
  resolveRtdbAuthToken
} from "./rtdb-auth.js";

const BUCKET_INTERVAL_MS = 15 * 60 * 1000;
const DEFAULT_STATUS_CACHE_TTL_SEC = 60;
const DEFAULT_VOTE_COOLDOWN_SEC = 1800;
const DEFAULT_MIN_DELAY_THRESHOLD = 3;
const DEFAULT_RETENTION_HOURS = 24;
const MAX_VOTE_BODY_BYTES = 2048;
const DISCLAIMER_JA = "利用者投稿による参考情報であり、公式の運行情報ではありません。";
const ALLOWED_STATUSES = new Set(["delay", "normal"]);

function parsePositiveInt(raw, fallback) {
  const parsed = Number.parseInt(String(raw ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getUtcDateString(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getBucketKey(nowMs = Date.now()) {
  const flooredMs = Math.floor(nowMs / BUCKET_INTERVAL_MS) * BUCKET_INTERVAL_MS;
  const d = new Date(flooredMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}${mm}${dd}_${hh}${min}`;
}

export function getRecentBucketKeys(nowMs = Date.now(), count = 2) {
  const keys = [];
  for (let i = 0; i < count; i++) {
    keys.push(getBucketKey(nowMs - i * BUCKET_INTERVAL_MS));
  }
  return keys;
}

export function parseBucketKeyMs(bucketKey) {
  const match = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})$/.exec(String(bucketKey ?? ""));
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  return Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
}

export function aggregateDelayBuckets(bucketPayloads, minDelayThreshold = DEFAULT_MIN_DELAY_THRESHOLD) {
  const totals = new Map();
  for (const bucketData of bucketPayloads) {
    if (!bucketData || typeof bucketData !== "object") continue;
    for (const [lineId, counts] of Object.entries(bucketData)) {
      if (!ALLOWED_LINE_IDS.has(lineId) || !counts || typeof counts !== "object") continue;
      const delay = Number.isFinite(Number(counts.delay)) && Number(counts.delay) > 0
        ? Math.floor(Number(counts.delay))
        : 0;
      const normal = Number.isFinite(Number(counts.normal)) && Number(counts.normal) > 0
        ? Math.floor(Number(counts.normal))
        : 0;
      const prev = totals.get(lineId) || { delay: 0, normal: 0 };
      prev.delay += delay;
      prev.normal += normal;
      totals.set(lineId, prev);
    }
  }

  const filtered = {};
  for (const [lineId, counts] of totals.entries()) {
    if (counts.delay >= minDelayThreshold && counts.delay > counts.normal) {
      filtered[lineId] = { delay: counts.delay, normal: counts.normal };
    }
  }
  return filtered;
}

export function resolveCorsOrigin(request, env) {
  const origin = request.headers.get("Origin");
  const rawAllowed = String(env?.ALLOWED_ORIGINS ?? "").trim();
  if (rawAllowed === "*") {
    return "*";
  }
  const allowList = rawAllowed
    ? rawAllowed.split(",").map((v) => v.trim()).filter(Boolean)
    : ["https://toei-pass-navi.web.app", "https://toei-pass-navi.firebaseapp.com"];

  if (!origin) {
    return allowList[0] || "*";
  }
  if (allowList.includes(origin)) {
    return origin;
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return allowList[0] || "https://toei-pass-navi.web.app";
}

export function buildCorsHeaders(request, env, extra = {}) {
  return {
    "Access-Control-Allow-Origin": resolveCorsOrigin(request, env),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    ...extra
  };
}

function jsonResponse(payload, status, request, env, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildCorsHeaders(request, env, {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    })
  });
}

export async function sha256Hex(text) {
  const encoded = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeVoterHash({ ip, dailySalt, lineId }) {
  return sha256Hex(`${ip}:${dailySalt}:${lineId}`);
}

function getClientIp(request) {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get("X-Forwarded-For");
  if (forwarded && forwarded.trim()) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  return "unknown";
}

function getDefaultCache() {
  if (typeof caches !== "undefined" && caches && caches.default) {
    return caches.default;
  }
  return null;
}

async function handleGetStatus(request, env, ctx, nowMs) {
  const ttlSec = parsePositiveInt(env?.STATUS_CACHE_TTL_SEC, DEFAULT_STATUS_CACHE_TTL_SEC);
  const minThreshold = parsePositiveInt(env?.MIN_DELAY_THRESHOLD, DEFAULT_MIN_DELAY_THRESHOLD);
  const cache = getDefaultCache();
  const url = new URL(request.url);
  const cacheKey = new Request(`${url.origin}/api/v1/delay-status`, { method: "GET" });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const bodyText = await cached.text();
      return new Response(bodyText, {
        status: 200,
        headers: buildCorsHeaders(request, env, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, max-age=${ttlSec}`,
          "X-Content-Type-Options": "nosniff",
          "X-Cache": "HIT"
        })
      });
    }
  }

  const baseUrl = String(env?.RTDB_BASE_URL ?? "").trim();
  if (!baseUrl) {
    return jsonResponse(
      { ok: false, error: "rtdb_unconfigured", lines: {}, disclaimer: DISCLAIMER_JA },
      503,
      request,
      env,
      { "Cache-Control": "no-store" }
    );
  }

  // Warm isolate auth token once before fanning out bucket reads.
  await resolveRtdbAuthToken(env, nowMs);

  const buckets = getRecentBucketKeys(nowMs, 2);
  const bucketPayloads = await Promise.all(
    buckets.map(async (bucketKey) => {
      const res = await fetchRtdb(env, `/delay_buckets/${bucketKey}.json`, {
        init: { method: "GET" },
        nowMs
      });
      if (!res.ok) {
        throw new Error(`RTDB read failed with status ${res.status}`);
      }
      return res.json();
    })
  );

  const lines = aggregateDelayBuckets(bucketPayloads, minThreshold);
  const body = {
    updatedAt: new Date(nowMs).toISOString(),
    windowMinutes: 30,
    threshold: minThreshold,
    buckets,
    lines,
    disclaimer: DISCLAIMER_JA
  };
  const serialized = JSON.stringify(body);

  if (cache) {
    const cacheRes = new Response(serialized, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${ttlSec}`
      }
    });
    const putPromise = cache.put(cacheKey, cacheRes);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return new Response(serialized, {
    status: 200,
    headers: buildCorsHeaders(request, env, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${ttlSec}`,
      "X-Content-Type-Options": "nosniff",
      "X-Cache": "MISS"
    })
  });
}

async function handlePostVote(request, env, ctx, nowMs) {
  const contentLength = Number.parseInt(request.headers.get("Content-Length") || "0", 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_VOTE_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "payload_too_large" }, 413, request, env, {
      "Cache-Control": "no-store"
    });
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_VOTE_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "payload_too_large" }, 413, request, env, {
      "Cache-Control": "no-store"
    });
  }

  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400, request, env, {
      "Cache-Control": "no-store"
    });
  }

  const lineId = typeof parsed?.lineId === "string" ? parsed.lineId.trim() : "";
  const status = typeof parsed?.status === "string" ? parsed.status.trim() : "";

  if (!lineId || !ALLOWED_LINE_IDS.has(lineId)) {
    return jsonResponse({ ok: false, error: "invalid_line_id" }, 400, request, env, {
      "Cache-Control": "no-store"
    });
  }
  if (!ALLOWED_STATUSES.has(status)) {
    return jsonResponse({ ok: false, error: "invalid_status" }, 400, request, env, {
      "Cache-Control": "no-store"
    });
  }

  const saltSecret = String(env?.RATE_LIMIT_SALT ?? "").trim();
  if (!saltSecret) {
    return jsonResponse({ ok: false, error: "server_misconfigured" }, 503, request, env, {
      "Cache-Control": "no-store"
    });
  }
  if (!String(env?.RTDB_BASE_URL ?? "").trim()) {
    return jsonResponse({ ok: false, error: "rtdb_unconfigured" }, 503, request, env, {
      "Cache-Control": "no-store"
    });
  }

  // Fail closed on missing/invalid RTDB auth config before recording rate limits.
  await resolveRtdbAuthToken(env, nowMs);

  const cooldownSec = parsePositiveInt(env?.VOTE_COOLDOWN_SEC, DEFAULT_VOTE_COOLDOWN_SEC);
  const dailySalt = `${saltSecret}:${getUtcDateString(nowMs)}`;
  const voterHash = await computeVoterHash({
    ip: getClientIp(request),
    dailySalt,
    lineId
  });

  const cache = getDefaultCache();
  const rateLimitKey = new Request(`https://rate-limit.internal/v1/vote/${voterHash}`, { method: "GET" });
  if (cache) {
    const existing = await cache.match(rateLimitKey);
    if (existing) {
      return jsonResponse(
        { ok: false, error: "rate_limited", retryAfterSeconds: cooldownSec },
        429,
        request,
        env,
        { "Cache-Control": "no-store", "Retry-After": String(cooldownSec) }
      );
    }
  }

  const bucketKey = getBucketKey(nowMs);
  const patchRes = await fetchRtdb(
    env,
    `/delay_buckets/${bucketKey}/${encodeURIComponent(lineId)}.json`,
    {
      init: {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [status]: { ".sv": { increment: 1 } }
        })
      },
      nowMs
    }
  );

  if (!patchRes.ok) {
    throw new Error(`RTDB write failed with status ${patchRes.status}`);
  }

  if (cache) {
    const marker = new Response("1", {
      status: 200,
      headers: { "Cache-Control": `public, max-age=${cooldownSec}` }
    });
    const putPromise = cache.put(rateLimitKey, marker);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  console.log(JSON.stringify({
    event: "delay_vote_recorded",
    lineId,
    status,
    bucket: bucketKey
  }));

  return jsonResponse(
    {
      ok: true,
      lineId,
      status,
      bucket: bucketKey,
      cooldownSeconds: cooldownSec,
      disclaimer: DISCLAIMER_JA
    },
    200,
    request,
    env,
    { "Cache-Control": "no-store" }
  );
}

export async function cleanupOldBuckets(env, nowMs = Date.now()) {
  const baseUrl = String(env?.RTDB_BASE_URL ?? "").trim();
  if (!baseUrl) return { deleted: 0 };

  const retentionHours = parsePositiveInt(env?.BUCKET_RETENTION_HOURS, DEFAULT_RETENTION_HOURS);
  const cutoffMs = nowMs - retentionHours * 60 * 60 * 1000;
  await resolveRtdbAuthToken(env, nowMs);

  const res = await fetchRtdb(env, "/delay_buckets.json", {
    queryParams: { shallow: "true" },
    init: { method: "GET" },
    nowMs
  });
  if (!res.ok) {
    throw new Error(`RTDB shallow list failed with status ${res.status}`);
  }
  const keysObj = await res.json();
  if (!keysObj || typeof keysObj !== "object") {
    return { deleted: 0 };
  }

  const staleKeys = Object.keys(keysObj).filter((key) => {
    const ts = parseBucketKeyMs(key);
    return ts !== null && ts < cutoffMs;
  });

  await Promise.all(
    staleKeys.map(async (key) => {
      const delRes = await fetchRtdb(env, `/delay_buckets/${encodeURIComponent(key)}.json`, {
        init: { method: "DELETE" },
        nowMs
      });
      if (!delRes.ok) {
        throw new Error(`RTDB delete failed for ${key}: ${delRes.status}`);
      }
    })
  );

  return { deleted: staleKeys.length };
}

export async function handleRequest(request, env, ctx, nowMs = Date.now()) {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(request, env)
    });
  }

  try {
    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      return jsonResponse(
        { status: "ok", service: "toei-navi-delay-vote", allowedLines: ALLOWED_LINE_IDS.size },
        200,
        request,
        env,
        { "Cache-Control": "no-store" }
      );
    }

    if (request.method === "GET" && url.pathname === "/api/v1/delay-status") {
      return await handleGetStatus(request, env, ctx, nowMs);
    }

    if (request.method === "POST" && url.pathname === "/api/v1/delay-vote") {
      return await handlePostVote(request, env, ctx, nowMs);
    }

    return jsonResponse({ ok: false, error: "not_found" }, 404, request, env, {
      "Cache-Control": "no-store"
    });
  } catch (err) {
    if (err instanceof RtdbAuthConfigError) {
      console.error(JSON.stringify({
        event: "worker_config_error",
        path: url.pathname,
        method: request.method,
        error: err.code
      }));
      return jsonResponse({ ok: false, error: err.code }, 503, request, env, {
        "Cache-Control": "no-store"
      });
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error(JSON.stringify({
      event: "worker_error",
      path: url.pathname,
      method: request.method,
      error: message
    }));
    return jsonResponse({ ok: false, error: "internal_error" }, 500, request, env, {
      "Cache-Control": "no-store"
    });
  }
}

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx, Date.now());
  },
  async scheduled(_event, env, ctx) {
    const task = cleanupOldBuckets(env, Date.now())
      .then((res) => console.log(JSON.stringify({ event: "bucket_cleanup", ...res })))
      .catch((err) => console.error(JSON.stringify({
        event: "bucket_cleanup_error",
        error: err instanceof Error ? err.message : String(err)
      })));
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  }
};
