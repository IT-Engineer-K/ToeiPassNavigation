(function (globalScope) {
  "use strict";

  const CACHE_STORAGE_KEY = "toei_delay_status_cache_v1";
  const COOLDOWN_STORAGE_KEY = "toei_delay_vote_cooldown_v1";
  const STATUS_TTL_MS = 4 * 60 * 1000;
  const VOTE_COOLDOWN_MS = 30 * 60 * 1000;
  const REQUEST_TIMEOUT_MS = 4000;
  const DISCLAIMER_JA = "利用者投稿による参考情報であり、公式の運行情報ではありません";
  const ALLOWED_STATUSES = new Set(["delay", "normal"]);
  // Auto-synced with workers/delay-vote/src/allowed-lines.js (122 Kanto lines)
  const DELAY_VOTE_ALLOWED_LINE_IDS = new Set([
    "CHIBA_MONORAIL_1", "CHIBA_MONORAIL_2", "DISNEY_RESORT_LINE", "ENODEN_LINE",
    "HAKONE_CABLE", "HAKONE_TOZAN_RAIL", "HOKUSO_LINE",
    "JR_CHUO", "JR_HACHIKO", "JR_ITO", "JR_ITSUKAICHI", "JR_JOBAN", "JR_KAWAGOE",
    "JR_KEIHIN", "JR_KEIYO", "JR_MUSASHINO", "JR_NAMBU", "JR_NARITA", "JR_NEGISHI",
    "JR_OME", "JR_SAGAMI", "JR_SAIKYO", "JR_SOBU", "JR_SOTOBO", "JR_TAKASAKI",
    "JR_TOKAIDO", "JR_TSURUMI", "JR_UCHIBO", "JR_YAMANOTE", "JR_YOKOHAMA", "JR_YOKOSUKA",
    "KEIKYU_AIRPORT", "KEIKYU_DAISHI", "KEIKYU_KURIHAMA", "KEIKYU_MAIN", "KEIKYU_ZUSHI",
    "KEIO_BUS_LINE", "KEIO_DOBUTSUEN", "KEIO_INOKASHIRA", "KEIO_KEIBAJO",
    "KEIO_MAIN", "KEIO_SAGAMIHARA", "KEIO_TAKAO",
    "KEISEI_CHIBA", "KEISEI_CHIHARA", "KEISEI_HIGASHI_NARITA", "KEISEI_KANAMACHI",
    "KEISEI_MAIN", "KEISEI_MATSUDO", "KEISEI_NARITA_SKY", "KEISEI_OSHIAGE",
    "METRO_CHIYODA", "METRO_FUKUTOSHIN", "METRO_GINZA", "METRO_HANZOMON",
    "METRO_HIBIYA", "METRO_MARUNOUCHI", "METRO_MARUNOUCHI_BRANCH",
    "METRO_NAMBOKU", "METRO_TOZAI", "METRO_YURAKUCHO",
    "MINATOMIRAI_LINE", "MIR_TX", "NEW_SHUTTLE_LINE",
    "ODAKYU_ENOSHIMA", "ODAKYU_MAIN", "ODAKYU_TAMA",
    "RYUTETSU_LINE", "SAITAMA_RAILWAY_LINE", "SEASIDE_LINE_MAIN",
    "SEIBU_CHICHIBU", "SEIBU_HAIJIMA", "SEIBU_IKEBUKURO", "SEIBU_KOKUBUNJI",
    "SEIBU_SAYAMA", "SEIBU_SEIBUEN", "SEIBU_SHINJUKU", "SEIBU_TAMAGAWA",
    "SEIBU_TAMAKO", "SEIBU_TOSHIMA", "SEIBU_YAMAGUCHI", "SEIBU_YURAKUCHO",
    "SHIBAYAMA_LINE", "SHONAN_MONORAIL_LINE",
    "SOTETSU_IZUMINO", "SOTETSU_MAIN", "SOTETSU_SHIN_YOKOHAMA", "TAMA_MONORAIL_LINE",
    "TOBU_DAISHI", "TOBU_KAMEIDO", "TOBU_KIRYU", "TOBU_KOIZUMI", "TOBU_LINES",
    "TOBU_NIKKO", "TOBU_OGOSE", "TOBU_SANO", "TOBU_TOJO", "TOBU_URBAN_PARK", "TOBU_UTSUNOMIYA",
    "TOEI_ARAKAWA", "TOEI_ASAKUSA", "TOEI_BUS_MAIN", "TOEI_MITA",
    "TOEI_OEDO", "TOEI_SHINJUKU", "TOEI_TONERI",
    "TOKYO_MONORAIL_LINE",
    "TOKYU_DENENTOSHI", "TOKYU_IKEGAMI", "TOKYU_KODOMONOKUNI", "TOKYU_MEGURO",
    "TOKYU_OIMACHI", "TOKYU_SETAGAYA", "TOKYU_SHIN_YOKOHAMA", "TOKYU_TAMAGAWA", "TOKYU_TOYOKO",
    "TOYO_RAPID_LINE", "TWR_RINKAI", "YAMAMAN_LINE",
    "YOKOHAMA_BLUE", "YOKOHAMA_GREEN", "YURIKAMOME_LINE"
  ]);

  function isLineSupported(lineId) {
    return typeof lineId === "string" && DELAY_VOTE_ALLOWED_LINE_IDS.has(lineId);
  }

  function sanitizeApiBaseUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    if (/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/.test(trimmed)) {
      return trimmed;
    }
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) {
      return trimmed;
    }
    return "";
  }

  function resolveDefaultApiBaseUrl() {
    if (typeof globalScope.TOEI_DELAY_VOTE_API_URL === "string") {
      const configured = sanitizeApiBaseUrl(globalScope.TOEI_DELAY_VOTE_API_URL);
      if (configured) return configured;
    }
    if (typeof document !== "undefined" && document.querySelector) {
      const meta = document.querySelector('meta[name="delay-vote-api"]');
      if (meta) {
        const metaUrl = sanitizeApiBaseUrl(meta.getAttribute("content"));
        if (metaUrl) return metaUrl;
      }
    }
    return "";
  }

  function getDefaultStorage() {
    try {
      if (typeof globalScope.localStorage !== "undefined") {
        return globalScope.localStorage;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function safeReadJson(storage, key) {
    if (!storage) return null;
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function safeWriteJson(storage, key, value) {
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Ignore storage quota / private-browsing errors
    }
  }

  function normalizeLinesMap(rawLines) {
    const clean = {};
    if (!rawLines || typeof rawLines !== "object") return clean;
    for (const [lineId, counts] of Object.entries(rawLines)) {
      if (!lineId || lineId === "TRANSFER_WALK_LINE" || !counts || typeof counts !== "object") continue;
      const delay = Number.isFinite(Number(counts.delay)) ? Math.max(0, Math.floor(Number(counts.delay))) : 0;
      const normal = Number.isFinite(Number(counts.normal)) ? Math.max(0, Math.floor(Number(counts.normal))) : 0;
      if (delay >= 3 && delay > normal) {
        clean[lineId] = { delay, normal };
      }
    }
    return clean;
  }

  function createDelayVoteClient(options = {}) {
    const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
    const fetchImpl = options.fetchImpl || (typeof globalScope.fetch === "function" ? globalScope.fetch.bind(globalScope) : null);
    const statusTtlMs = Number.isFinite(options.statusTtlMs) && options.statusTtlMs > 0 ? options.statusTtlMs : STATUS_TTL_MS;
    const cooldownMs = Number.isFinite(options.cooldownMs) && options.cooldownMs > 0 ? options.cooldownMs : VOTE_COOLDOWN_MS;
    const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : REQUEST_TIMEOUT_MS;
    let apiBaseUrl = sanitizeApiBaseUrl(options.apiBaseUrl !== undefined ? options.apiBaseUrl : resolveDefaultApiBaseUrl());
    let inMemoryStatuses = {};
    let inFlightFetch = null;

    function isConfigured() {
      return Boolean(apiBaseUrl && fetchImpl);
    }

    function setApiBaseUrl(url) {
      apiBaseUrl = sanitizeApiBaseUrl(url);
      inMemoryStatuses = {};
    }

    function getApiBaseUrl() {
      return apiBaseUrl;
    }

    function getCachedEntry() {
      const entry = safeReadJson(storage, CACHE_STORAGE_KEY);
      if (!entry || typeof entry !== "object" || typeof entry.fetchedAt !== "number") {
        return null;
      }
      return {
        fetchedAt: entry.fetchedAt,
        lines: normalizeLinesMap(entry.lines)
      };
    }

    function getCachedStatusMap(nowMs = Date.now()) {
      const entry = getCachedEntry();
      if (!entry) return null;
      if (nowMs - entry.fetchedAt >= statusTtlMs) {
        return null;
      }
      return entry.lines;
    }

    function getStatusMap(nowMs = Date.now()) {
      const cached = getCachedStatusMap(nowMs);
      if (cached) {
        inMemoryStatuses = cached;
        return cached;
      }
      return inMemoryStatuses;
    }

    function getDelayInfo(lineId, nowMs = Date.now()) {
      if (!isConfigured() || !lineId || lineId === "TRANSFER_WALK_LINE") return null;
      const map = getStatusMap(nowMs);
      return map[lineId] || null;
    }

    async function fetchDelayStatus(opts = {}) {
      const nowMs = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
      const force = Boolean(opts.force);

      if (!isConfigured()) {
        return { configured: false, lines: {}, fromCache: false };
      }

      if (!force) {
        const fresh = getCachedStatusMap(nowMs);
        if (fresh) {
          inMemoryStatuses = fresh;
          return { configured: true, lines: fresh, fromCache: true };
        }
      }

      if (inFlightFetch) {
        return inFlightFetch;
      }

      inFlightFetch = (async () => {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          const res = await fetchImpl(`${apiBaseUrl}/api/v1/delay-status`, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller ? controller.signal : undefined
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const payload = await res.json();
          const lines = normalizeLinesMap(payload && payload.lines);
          inMemoryStatuses = lines;
          safeWriteJson(storage, CACHE_STORAGE_KEY, { fetchedAt: nowMs, lines });
          return { configured: true, lines, fromCache: false };
        } catch (err) {
          const stale = getCachedEntry();
          const fallbackLines = stale ? stale.lines : inMemoryStatuses;
          return {
            configured: true,
            lines: fallbackLines,
            fromCache: Boolean(stale),
            error: err instanceof Error ? err.message : String(err)
          };
        } finally {
          if (timer) clearTimeout(timer);
          inFlightFetch = null;
        }
      })();

      return inFlightFetch;
    }

    function readCooldownMap(nowMs = Date.now()) {
      const raw = safeReadJson(storage, COOLDOWN_STORAGE_KEY);
      if (!raw || typeof raw !== "object") return {};
      const cleaned = {};
      let changed = false;
      for (const [lineId, expiresAt] of Object.entries(raw)) {
        if (typeof expiresAt === "number" && expiresAt > nowMs) {
          cleaned[lineId] = expiresAt;
        } else {
          changed = true;
        }
      }
      if (changed) {
        safeWriteJson(storage, COOLDOWN_STORAGE_KEY, cleaned);
      }
      return cleaned;
    }

    function getCooldownRemainingMs(lineId, nowMs = Date.now()) {
      if (!lineId) return 0;
      const map = readCooldownMap(nowMs);
      const expiresAt = map[lineId];
      if (typeof expiresAt !== "number" || expiresAt <= nowMs) return 0;
      return expiresAt - nowMs;
    }

    function getCooldownRemainingMinutes(lineId, nowMs = Date.now()) {
      const remaining = getCooldownRemainingMs(lineId, nowMs);
      return remaining > 0 ? Math.ceil(remaining / 60000) : 0;
    }

    function recordCooldown(lineId, nowMs = Date.now(), customCooldownSec) {
      const map = readCooldownMap(nowMs);
      const durationMs = Number.isFinite(customCooldownSec) && customCooldownSec > 0
        ? customCooldownSec * 1000
        : cooldownMs;
      map[lineId] = nowMs + durationMs;
      safeWriteJson(storage, COOLDOWN_STORAGE_KEY, map);
    }

    async function submitVote(lineId, status, nowMs = Date.now()) {
      if (!isConfigured()) {
        return { ok: false, error: "not_configured" };
      }
      if (!lineId || lineId === "TRANSFER_WALK_LINE") {
        return { ok: false, error: "invalid_line_id" };
      }
      if (!ALLOWED_STATUSES.has(status)) {
        return { ok: false, error: "invalid_status" };
      }
      const remainingMs = getCooldownRemainingMs(lineId, nowMs);
      if (remainingMs > 0) {
        return {
          ok: false,
          rateLimited: true,
          cooldownMinutes: Math.ceil(remainingMs / 60000),
          error: "cooldown_active"
        };
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetchImpl(`${apiBaseUrl}/api/v1/delay-vote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lineId, status }),
          signal: controller ? controller.signal : undefined
        });

        let payload = {};
        try {
          payload = await res.json();
        } catch (_parseErr) {
          payload = {};
        }

        if (res.status === 429) {
          const retrySec = Number(payload.retryAfterSeconds) || Math.floor(cooldownMs / 1000);
          recordCooldown(lineId, nowMs, retrySec);
          return {
            ok: false,
            rateLimited: true,
            cooldownMinutes: Math.ceil(retrySec / 60),
            error: "rate_limited"
          };
        }

        if (!res.ok || !payload.ok) {
          return { ok: false, error: payload.error || `HTTP ${res.status}` };
        }

        const serverCooldownSec = Number(payload.cooldownSeconds) || Math.floor(cooldownMs / 1000);
        recordCooldown(lineId, nowMs, serverCooldownSec);
        return {
          ok: true,
          lineId,
          status,
          cooldownMinutes: Math.ceil(serverCooldownSec / 60)
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    return {
      DISCLAIMER_JA,
      isConfigured,
      isLineSupported,
      setApiBaseUrl,
      getApiBaseUrl,
      getCachedStatusMap,
      getStatusMap,
      getDelayInfo,
      fetchDelayStatus,
      getCooldownRemainingMs,
      getCooldownRemainingMinutes,
      submitVote
    };
  }

  const exported = {
    DISCLAIMER_JA,
    STATUS_TTL_MS,
    VOTE_COOLDOWN_MS,
    DELAY_VOTE_ALLOWED_LINE_IDS,
    isLineSupported,
    sanitizeApiBaseUrl,
    createDelayVoteClient
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.DelayVoteClientFactory = exported;
    globalScope.DelayVoteManager = createDelayVoteClient();
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
