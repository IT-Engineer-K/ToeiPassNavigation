(function (globalScope) {
  "use strict";

  const ROUTE_HISTORY_STORAGE_KEY = "toei_route_history_v1";
  const MAX_ROUTE_HISTORY_ITEMS = 8;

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
    if (!storage || typeof storage.getItem !== "function") return null;
    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function safeWriteJson(storage, key, value) {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Ignore storage quota or private-browsing errors
    }
  }

  function safeRemoveKey(storage, key) {
    if (!storage) return;
    try {
      if (typeof storage.removeItem === "function") {
        storage.removeItem(key);
      } else if (typeof storage.setItem === "function") {
        storage.setItem(key, "[]");
      }
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function createRouteHistoryManager(options = {}) {
    const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
    const maxItems = Number.isFinite(options.maxItems) && options.maxItems > 0
      ? Math.floor(options.maxItems)
      : MAX_ROUTE_HISTORY_ITEMS;
    const isValidStationId = typeof options.isValidStationId === "function"
      ? options.isValidStationId
      : () => true;

    function normalizeEntries(rawList) {
      if (!Array.isArray(rawList)) return [];
      const seen = new Set();
      const cleaned = [];
      for (const item of rawList) {
        if (!item || typeof item !== "object") continue;
        const from = typeof item.from === "string" ? item.from.trim() : "";
        const to = typeof item.to === "string" ? item.to.trim() : "";
        if (!from || !to || from === to) continue;
        if (!isValidStationId(from) || !isValidStationId(to)) continue;
        const key = `${from}->${to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const updatedAt = Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : 0;
        cleaned.push({ from, to, updatedAt });
        if (cleaned.length >= maxItems) break;
      }
      return cleaned;
    }

    function loadHistory() {
      const raw = safeReadJson(storage, ROUTE_HISTORY_STORAGE_KEY);
      return normalizeEntries(raw);
    }

    function recordSearch(fromId, toId, nowMs = Date.now()) {
      const from = typeof fromId === "string" ? fromId.trim() : "";
      const to = typeof toId === "string" ? toId.trim() : "";
      if (!from || !to || from === to) {
        return loadHistory();
      }
      if (!isValidStationId(from) || !isValidStationId(to)) {
        return loadHistory();
      }
      const existing = loadHistory().filter((item) => !(item.from === from && item.to === to));
      const updated = [{ from, to, updatedAt: nowMs }, ...existing].slice(0, maxItems);
      safeWriteJson(storage, ROUTE_HISTORY_STORAGE_KEY, updated);
      return updated;
    }

    function clearHistory() {
      safeRemoveKey(storage, ROUTE_HISTORY_STORAGE_KEY);
      return [];
    }

    function buildQuickQueries(presets = [], getStationName = (id) => id) {
      const history = loadHistory();
      const seen = new Set();
      const merged = [];

      for (const item of history) {
        const key = `${item.from}->${item.to}`;
        seen.add(key);
        merged.push({
          from: item.from,
          to: item.to,
          label: `${getStationName(item.from)} → ${getStationName(item.to)}`,
          isHistory: true,
          updatedAt: item.updatedAt
        });
      }

      if (Array.isArray(presets)) {
        for (const p of presets) {
          if (!p || typeof p.from !== "string" || typeof p.to !== "string") continue;
          const key = `${p.from}->${p.to}`;
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push({
            from: p.from,
            to: p.to,
            label: p.label || `${getStationName(p.from)} → ${getStationName(p.to)}`,
            isHistory: false
          });
        }
      }

      return merged;
    }

    return {
      loadHistory,
      recordSearch,
      clearHistory,
      buildQuickQueries
    };
  }

  const exported = {
    ROUTE_HISTORY_STORAGE_KEY,
    MAX_ROUTE_HISTORY_ITEMS,
    createRouteHistoryManager
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.RouteHistoryManagerFactory = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
