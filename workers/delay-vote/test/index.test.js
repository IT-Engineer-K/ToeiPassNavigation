import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, {
  aggregateDelayBuckets,
  cleanupOldBuckets,
  computeVoterHash,
  getBucketKey,
  getRecentBucketKeys,
  handleRequest
} from "../src/index.js";
import { ALLOWED_LINE_IDS } from "../src/allowed-lines.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

function createMockEnv(overrides = {}) {
  return {
    RTDB_BASE_URL: "https://konju-c33df-default-rtdb.firebaseio.com",
    RTDB_AUTH_TOKEN: "mock-rtdb-token",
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
    store,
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

test("ALLOWED_LINE_IDS matches api/v1/lines.json minus TRANSFER_WALK_LINE", () => {
  const linesPath = path.join(repoRoot, "api", "v1", "lines.json");
  const linesData = JSON.parse(fs.readFileSync(linesPath, "utf8"));
  const expected = Object.keys(linesData.lines).filter((id) => id !== "TRANSFER_WALK_LINE");
  assert.equal(ALLOWED_LINE_IDS.has("TRANSFER_WALK_LINE"), false);
  assert.equal(ALLOWED_LINE_IDS.size, expected.length);
  for (const id of expected) {
    assert.equal(ALLOWED_LINE_IDS.has(id), true, `Missing lineId: ${id}`);
  }
});

test("getBucketKey and getRecentBucketKeys floor to 15-minute UTC intervals", () => {
  const now = Date.UTC(2026, 11, 13, 5, 42, 30); // 2026-12-13T05:42:30Z
  assert.equal(getBucketKey(now), "20261213_0530");
  assert.deepEqual(getRecentBucketKeys(now, 2), ["20261213_0530", "20261213_0515"]);
});

test("aggregateDelayBuckets filters strictly by delay >= 3 && delay > normal", () => {
  const result = aggregateDelayBuckets(
    [
      {
        JR_YAMANOTE: { delay: 2, normal: 0 },
        TOEI_OEDO: { delay: 3, normal: 3 },
        TOEI_SHINJUKU: { delay: 2, normal: 1 },
        METRO_GINZA: { delay: 4, normal: 5 },
        TRANSFER_WALK_LINE: { delay: 10, normal: 0 },
        UNKNOWN_LINE: { delay: 9, normal: 0 }
      },
      {
        JR_YAMANOTE: { delay: 1, normal: 1 }, // total: delay=3, normal=1 -> PASS
        TOEI_SHINJUKU: { delay: 2, normal: 0 } // total: delay=4, normal=1 -> PASS
      }
    ],
    3
  );
  assert.deepEqual(result, {
    JR_YAMANOTE: { delay: 3, normal: 1 },
    TOEI_SHINJUKU: { delay: 4, normal: 1 }
  });
});

test("GET /api/v1/delay-status caches in Edge Cache for 60s TTL and refreshes after expiry", async () => {
  let nowMs = Date.UTC(2026, 11, 13, 6, 10, 0);
  const mockCache = createMockCache(() => nowMs);
  const origCaches = globalThis.caches;
  const origFetch = globalThis.fetch;

  let fetchCalls = 0;
  globalThis.caches = { default: mockCache };
  globalThis.fetch = async (url) => {
    fetchCalls += 1;
    if (String(url).includes("20261213_0600")) {
      return new Response(JSON.stringify({ TOEI_OEDO: { delay: 4, normal: 1 } }), { status: 200 });
    }
    return new Response("null", { status: 200 });
  };

  try {
    const env = createMockEnv();
    const ctx1 = createMockCtx();
    const req1 = new Request("https://delay-vote.example.workers.dev/api/v1/delay-status", {
      headers: { Origin: "https://toei-pass-navi.web.app" }
    });
    const res1 = await handleRequest(req1, env, ctx1, nowMs);
    await ctx1.flush();

    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get("X-Cache"), "MISS");
    assert.equal(res1.headers.get("Access-Control-Allow-Origin"), "https://toei-pass-navi.web.app");
    const json1 = await res1.json();
    assert.deepEqual(json1.lines, { TOEI_OEDO: { delay: 4, normal: 1 } });
    assert.equal(fetchCalls, 2); // 2 buckets

    // Within 60s TTL -> HIT without fetch
    nowMs += 30_000;
    const ctx2 = createMockCtx();
    const res2 = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-status"),
      env,
      ctx2,
      nowMs
    );
    await ctx2.flush();
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get("X-Cache"), "HIT");
    assert.equal(fetchCalls, 2);

    // After 60s TTL -> MISS and refreshes from RTDB
    nowMs += 31_000;
    const ctx3 = createMockCtx();
    const res3 = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-status"),
      env,
      ctx3,
      nowMs
    );
    await ctx3.flush();
    assert.equal(res3.status, 200);
    assert.equal(res3.headers.get("X-Cache"), "MISS");
    assert.equal(fetchCalls, 4);
  } finally {
    globalThis.caches = origCaches;
    globalThis.fetch = origFetch;
  }
});

test("POST /api/v1/delay-vote validates lineId/status, increments RTDB atomically, and enforces 30-min rate limit", async () => {
  let nowMs = Date.UTC(2026, 11, 13, 6, 20, 0);
  const mockCache = createMockCache(() => nowMs);
  const origCaches = globalThis.caches;
  const origFetch = globalThis.fetch;

  const rtdbWrites = [];
  globalThis.caches = { default: mockCache };
  globalThis.fetch = async (url, init) => {
    rtdbWrites.push({ url: String(url), method: init?.method, body: JSON.parse(init?.body || "{}") });
    return new Response(JSON.stringify({ delay: 1 }), { status: 200 });
  };

  try {
    const env = createMockEnv();

    // 1) Reject TRANSFER_WALK_LINE
    const badWalk = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "TRANSFER_WALK_LINE", status: "delay" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(badWalk.status, 400);
    assert.equal((await badWalk.json()).error, "invalid_line_id");

    // 2) Reject invalid status
    const badStatus = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "TOEI_OEDO", status: "suspended" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(badStatus.status, 400);
    assert.equal((await badStatus.json()).error, "invalid_status");

    // 3) Valid vote succeeds with atomic RTDB PATCH
    const ctx1 = createMockCtx();
    const okRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "TOEI_OEDO", status: "delay" })
      }),
      env,
      ctx1,
      nowMs
    );
    await ctx1.flush();
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.bucket, "20261213_0615");
    assert.equal(rtdbWrites.length, 1);
    assert.equal(rtdbWrites[0].method, "PATCH");
    assert.equal(
      rtdbWrites[0].url,
      "https://konju-c33df-default-rtdb.firebaseio.com/delay_buckets/20261213_0615/TOEI_OEDO.json?auth=mock-rtdb-token"
    );
    assert.deepEqual(rtdbWrites[0].body, { delay: { ".sv": { increment: 1 } } });

    // 4) Duplicate vote from same IP & lineId within 30 min -> 429
    nowMs += 10 * 60 * 1000;
    const dupRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "TOEI_OEDO", status: "normal" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(dupRes.status, 429);
    assert.equal(dupRes.headers.get("Retry-After"), "1800");
    assert.equal(rtdbWrites.length, 1);

    // 5) Same IP on different lineId -> allowed
    const otherLineRes = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "JR_YAMANOTE", status: "normal" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(otherLineRes.status, 200);
    assert.equal(rtdbWrites.length, 2);

    // 6) Same IP & original lineId after 30 min cooldown -> allowed
    nowMs += 21 * 60 * 1000;
    const afterCooldown = await handleRequest(
      new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
        body: JSON.stringify({ lineId: "TOEI_OEDO", status: "delay" })
      }),
      env,
      createMockCtx(),
      nowMs
    );
    assert.equal(afterCooldown.status, 200);
    assert.equal(rtdbWrites.length, 3);
  } finally {
    globalThis.caches = origCaches;
    globalThis.fetch = origFetch;
  }
});

test("computeVoterHash changes across IP, salt/day, and lineId", async () => {
  const h1 = await computeVoterHash({ ip: "198.51.100.1", dailySalt: "s:2026-12-13", lineId: "TOEI_OEDO" });
  const h2 = await computeVoterHash({ ip: "198.51.100.2", dailySalt: "s:2026-12-13", lineId: "TOEI_OEDO" });
  const h3 = await computeVoterHash({ ip: "198.51.100.1", dailySalt: "s:2026-12-14", lineId: "TOEI_OEDO" });
  const h4 = await computeVoterHash({ ip: "198.51.100.1", dailySalt: "s:2026-12-13", lineId: "JR_CHUO_RAPID" });
  assert.equal(h1.length, 64);
  assert.notEqual(h1, h2);
  assert.notEqual(h1, h3);
  assert.notEqual(h1, h4);
});

test("OPTIONS preflight and cleanupOldBuckets behave as expected", async () => {
  const env = createMockEnv();
  const optRes = await worker.fetch(
    new Request("https://delay-vote.example.workers.dev/api/v1/delay-vote", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:3000" }
    }),
    env,
    createMockCtx()
  );
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000");

  const origFetch = globalThis.fetch;
  const deletedUrls = [];
  globalThis.fetch = async (url, init) => {
    if (init?.method === "DELETE") {
      deletedUrls.push(String(url));
      return new Response("null", { status: 200 });
    }
    return new Response(
      JSON.stringify({
        "20261211_0000": true, // > 24h old -> delete
        "20261213_0500": true // recent -> keep
      }),
      { status: 200 }
    );
  };
  try {
    const res = await cleanupOldBuckets(env, Date.UTC(2026, 11, 13, 6, 0, 0));
    assert.equal(res.deleted, 1);
    assert.equal(deletedUrls.length, 1);
    assert.match(deletedUrls[0], /20261211_0000\.json\?auth=mock-rtdb-token$/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
