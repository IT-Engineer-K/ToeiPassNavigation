/**
 * delay-vote.js クライアントキャッシュ・クールダウン・安全フォールバック単体テスト
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  DISCLAIMER_JA,
  STATUS_TTL_MS,
  VOTE_COOLDOWN_MS,
  DELAY_VOTE_ALLOWED_LINE_IDS,
  isLineSupported,
  sanitizeApiBaseUrl,
  createDelayVoteClient
} = require("../delay-vote.js");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    }
  };
}

async function runTests() {
  // 1) URL sanitization
  assert.strictEqual(sanitizeApiBaseUrl("https://delay.example.workers.dev/"), "https://delay.example.workers.dev");
  assert.strictEqual(sanitizeApiBaseUrl("http://localhost:8787"), "http://localhost:8787");
  assert.strictEqual(sanitizeApiBaseUrl("javascript:alert(1)"), "");
  assert.strictEqual(sanitizeApiBaseUrl(""), "");

  // 2) Unconfigured client falls back safely without network calls
  let called = 0;
  const unconfigured = createDelayVoteClient({
    apiBaseUrl: "",
    storage: createMemoryStorage(),
    fetchImpl: async () => {
      called += 1;
      throw new Error("should not be called");
    }
  });
  assert.strictEqual(unconfigured.isConfigured(), false);
  const unconfStatus = await unconfigured.fetchDelayStatus();
  assert.deepStrictEqual(unconfStatus, { configured: false, lines: {}, fromCache: false });
  assert.strictEqual(unconfigured.getDelayInfo("TOEI_OEDO"), null);
  const unconfVote = await unconfigured.submitVote("TOEI_OEDO", "delay");
  assert.strictEqual(unconfVote.ok, false);
  assert.strictEqual(unconfVote.error, "not_configured");
  assert.strictEqual(called, 0);

  // 3) Configured client caches status for TTL (4 min) and falls back gracefully on network error
  const storage = createMemoryStorage();
  let fetchCount = 0;
  let shouldFail = false;
  const client = createDelayVoteClient({
    apiBaseUrl: "https://delay.example.workers.dev",
    storage,
    fetchImpl: async (url, init) => {
      fetchCount += 1;
      if (shouldFail) {
        throw new Error("network down");
      }
      if (init && init.method === "POST") {
        return {
          ok: true,
          status: 200,
          async json() {
            return { ok: true, cooldownSeconds: 1800 };
          }
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            lines: {
              JR_YAMANOTE: { delay: 5, normal: 1 },
              TOEI_MITA: { delay: 2, normal: 0 }, // ignored because < 3
              TRANSFER_WALK_LINE: { delay: 10, normal: 0 } // ignored
            }
          };
        }
      };
    }
  });

  assert.strictEqual(client.isConfigured(), true);
  assert(DISCLAIMER_JA.includes("公式の運行情報ではありません"));

  const t0 = 1_700_000_000_000;
  const res1 = await client.fetchDelayStatus({ nowMs: t0 });
  assert.strictEqual(res1.fromCache, false);
  assert.deepStrictEqual(res1.lines, { JR_YAMANOTE: { delay: 5, normal: 1 } });
  assert.deepStrictEqual(client.getDelayInfo("JR_YAMANOTE", t0 + 1000), { delay: 5, normal: 1 });
  assert.strictEqual(client.getDelayInfo("TOEI_MITA", t0 + 1000), null);
  assert.strictEqual(fetchCount, 1);

  // Within TTL (4 min) -> cache hit
  const res2 = await client.fetchDelayStatus({ nowMs: t0 + STATUS_TTL_MS - 10_000 });
  assert.strictEqual(res2.fromCache, true);
  assert.strictEqual(fetchCount, 1);

  // Expired TTL + network failure -> graceful fallback to stale cache
  shouldFail = true;
  const res3 = await client.fetchDelayStatus({ nowMs: t0 + STATUS_TTL_MS + 1000 });
  assert.strictEqual(fetchCount, 2);
  assert.strictEqual(res3.fromCache, true);
  assert.deepStrictEqual(res3.lines, { JR_YAMANOTE: { delay: 5, normal: 1 } });

  // 4) Voting and 30-min per-line cooldown
  shouldFail = false;
  const voteBadWalk = await client.submitVote("TRANSFER_WALK_LINE", "delay", t0);
  assert.strictEqual(voteBadWalk.ok, false);
  assert.strictEqual(voteBadWalk.error, "invalid_line_id");

  const voteOk = await client.submitVote("TOEI_OEDO", "delay", t0);
  assert.strictEqual(voteOk.ok, true);
  assert.strictEqual(voteOk.cooldownMinutes, 30);
  assert.strictEqual(client.getCooldownRemainingMinutes("TOEI_OEDO", t0 + 60_000), 29);

  // Duplicate vote within 30 min blocked locally
  const prevFetchCount = fetchCount;
  const voteBlocked = await client.submitVote("TOEI_OEDO", "normal", t0 + 5 * 60_000);
  assert.strictEqual(voteBlocked.ok, false);
  assert.strictEqual(voteBlocked.rateLimited, true);
  assert.strictEqual(fetchCount, prevFetchCount);

  // Different line allowed immediately
  const otherVote = await client.submitVote("JR_CHUO_RAPID", "normal", t0 + 5 * 60_000);
  assert.strictEqual(otherVote.ok, true);

  // Same line allowed after 30 min cooldown
  const afterCooldown = await client.submitVote("TOEI_OEDO", "normal", t0 + VOTE_COOLDOWN_MS + 1000);
  assert.strictEqual(afterCooldown.ok, true);

  // 5) 122 Kanto lines allowlist parity with workers/delay-vote/src/allowed-lines.js
  assert.strictEqual(DELAY_VOTE_ALLOWED_LINE_IDS.size, 122);
  assert.strictEqual(isLineSupported("TOEI_OEDO"), true);
  assert.strictEqual(isLineSupported("JR_CENTRAL_TOUKAIDOUSHINKANSEN"), false);
  assert.strictEqual(isLineSupported("TRANSFER_WALK_LINE"), false);

  const workerAllowedSrc = fs.readFileSync(
    path.join(__dirname, "..", "workers", "delay-vote", "src", "allowed-lines.js"),
    "utf-8"
  );
  const workerIds = [...workerAllowedSrc.matchAll(/"([A-Z0-9_]+)"/g)].map((m) => m[1]);
  assert.strictEqual(workerIds.length, 122);
  for (const id of workerIds) {
    assert.strictEqual(DELAY_VOTE_ALLOWED_LINE_IDS.has(id), true, `Missing in delay-vote.js: ${id}`);
  }

  console.log("✅ delay-vote.js クライアントキャッシュ・クールダウン単体テスト PASS");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
