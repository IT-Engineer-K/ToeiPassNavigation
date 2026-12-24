(function (globalScope) {
  "use strict";

  const ROUTE_HISTORY_STORAGE_KEY = "toei_route_history_v1";
  const SEARCH_STATE_STORAGE_KEY = "toei_search_state_v1";
  const FAVORITE_VIA_STORAGE_KEY = "toei_favorite_via_stations_v1";
  const MAX_ROUTE_HISTORY_ITEMS = 8;
  const MAX_VIA_STATIONS = 3;
  const MAX_FAVORITE_VIA_STATIONS = 5;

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

  function normalizeViaList(viaList, fromId = "", toId = "", isValidStationId = () => true, maxItems = MAX_VIA_STATIONS) {
    if (!Array.isArray(viaList)) return [];
    const from = typeof fromId === "string" ? fromId.trim() : "";
    const to = typeof toId === "string" ? toId.trim() : "";
    const seen = new Set();
    const cleaned = [];
    for (let i = 0; i < viaList.length; i++) {
      const raw = viaList[i];
      if (typeof raw !== "string") continue;
      const id = raw.trim();
      if (!id || (from && id === from) || (to && id === to)) continue;
      if (!isValidStationId(id)) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      cleaned.push(id);
      if (cleaned.length >= maxItems) break;
    }
    return cleaned;
  }

  function buildHistoryKey(from, via, to) {
    const viaKey = Array.isArray(via) && via.length > 0 ? via.join(",") : "";
    return `${from}->${viaKey}->${to}`;
  }

  function formatRouteLabel(from, via, to, getStationName = (id) => id) {
    const fromName = getStationName(from);
    const toName = getStationName(to);
    if (!Array.isArray(via) || via.length === 0) {
      return `${fromName} → ${toName}`;
    }
    const viaNames = via.map((id) => getStationName(id)).join("・");
    return `${fromName} → (経由: ${viaNames}) → ${toName}`;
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
        const via = normalizeViaList(item.via, from, to, isValidStationId, MAX_VIA_STATIONS);
        const key = buildHistoryKey(from, via, to);
        if (seen.has(key)) continue;
        seen.add(key);
        const updatedAt = Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : 0;
        cleaned.push({ from, to, via, updatedAt });
        if (cleaned.length >= maxItems) break;
      }
      return cleaned;
    }

    function loadHistory() {
      const raw = safeReadJson(storage, ROUTE_HISTORY_STORAGE_KEY);
      return normalizeEntries(raw);
    }

    function recordSearch(fromId, toId, viaIdsOrNow = [], maybeNow = undefined) {
      const from = typeof fromId === "string" ? fromId.trim() : "";
      const to = typeof toId === "string" ? toId.trim() : "";
      let rawVia = [];
      let nowMs = Date.now();
      if (Array.isArray(viaIdsOrNow)) {
        rawVia = viaIdsOrNow;
        if (maybeNow !== undefined && Number.isFinite(Number(maybeNow))) {
          nowMs = Number(maybeNow);
        }
      } else if (typeof viaIdsOrNow === "number" && Number.isFinite(viaIdsOrNow)) {
        nowMs = viaIdsOrNow;
      }

      if (!from || !to || from === to) {
        return loadHistory();
      }
      if (!isValidStationId(from) || !isValidStationId(to)) {
        return loadHistory();
      }
      const via = normalizeViaList(rawVia, from, to, isValidStationId, MAX_VIA_STATIONS);
      const targetKey = buildHistoryKey(from, via, to);
      const existing = loadHistory().filter((item) => buildHistoryKey(item.from, item.via, item.to) !== targetKey);
      const updated = [{ from, to, via, updatedAt: nowMs }, ...existing].slice(0, maxItems);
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
        const via = Array.isArray(item.via) ? item.via : [];
        const key = buildHistoryKey(item.from, via, item.to);
        seen.add(key);
        merged.push({
          from: item.from,
          to: item.to,
          via,
          label: formatRouteLabel(item.from, via, item.to, getStationName),
          isHistory: true,
          updatedAt: item.updatedAt
        });
      }

      if (Array.isArray(presets)) {
        for (const p of presets) {
          if (!p || typeof p.from !== "string" || typeof p.to !== "string") continue;
          const via = normalizeViaList(p.via, p.from, p.to, isValidStationId, MAX_VIA_STATIONS);
          const key = buildHistoryKey(p.from, via, p.to);
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push({
            from: p.from,
            to: p.to,
            via,
            label: p.label || formatRouteLabel(p.from, via, p.to, getStationName),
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

  function createFavoriteViaManager(options = {}) {
    const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
    const maxItems = Number.isFinite(options.maxItems) && options.maxItems > 0
      ? Math.floor(options.maxItems)
      : MAX_FAVORITE_VIA_STATIONS;
    const isValidStationId = typeof options.isValidStationId === "function"
      ? options.isValidStationId
      : () => true;

    function normalizeFavorites(rawList) {
      return normalizeViaList(rawList, "", "", isValidStationId, maxItems);
    }

    function loadFavorites() {
      const raw = safeReadJson(storage, FAVORITE_VIA_STORAGE_KEY);
      return normalizeFavorites(raw);
    }

    function saveFavorites(list) {
      const cleaned = normalizeFavorites(list);
      safeWriteJson(storage, FAVORITE_VIA_STORAGE_KEY, cleaned);
      return cleaned;
    }

    function addFavorite(stationId) {
      const id = typeof stationId === "string" ? stationId.trim() : "";
      const current = loadFavorites();
      if (!id || !isValidStationId(id)) {
        return current;
      }
      if (current.includes(id)) {
        return current;
      }
      const next = current.length >= maxItems
        ? [...current.slice(current.length - maxItems + 1), id]
        : [...current, id];
      return saveFavorites(next);
    }

    function removeFavorite(stationId) {
      const id = typeof stationId === "string" ? stationId.trim() : "";
      const current = loadFavorites();
      if (!id) return current;
      const next = current.filter((item) => item !== id);
      return saveFavorites(next);
    }

    function toggleFavorite(stationId) {
      const id = typeof stationId === "string" ? stationId.trim() : "";
      const current = loadFavorites();
      if (!id || !isValidStationId(id)) {
        return current;
      }
      if (current.includes(id)) {
        return removeFavorite(id);
      }
      return addFavorite(id);
    }

    function clearFavorites() {
      safeRemoveKey(storage, FAVORITE_VIA_STORAGE_KEY);
      return [];
    }

    return {
      loadFavorites,
      addFavorite,
      removeFavorite,
      toggleFavorite,
      clearFavorites
    };
  }

  function normalizeSearchText(text) {
    if (text === null || text === undefined) return "";
    const raw = String(text);
    const nfkc = typeof raw.normalize === "function" ? raw.normalize("NFKC") : raw;
    return nfkc
      .replace(/[\u30A1-\u30F6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .trim()
      .toLowerCase();
  }

  function stripStationParen(text) {
    return String(text || "").replace(/[（(].*?[)）]/g, "").trim();
  }

  function buildStationSearchIndex(stations) {
    const list = Array.isArray(stations) ? stations : [];
    const index = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const st = list[i] || {};
      const nameStr = String(st.name || "");
      const normName = normalizeSearchText(nameStr);
      const baseName = normalizeSearchText(stripStationParen(nameStr));
      const namesVals = st.names && typeof st.names === "object" ? Object.values(st.names) : [];
      const normNames = [];
      const baseNames = [];
      for (let j = 0; j < namesVals.length; j++) {
        const nn = normalizeSearchText(namesVals[j]);
        if (nn) normNames.push(nn);
        const bn = normalizeSearchText(stripStationParen(namesVals[j]));
        if (bn) baseNames.push(bn);
      }
      const normKana = normalizeSearchText(st.kana || "");
      const kanaTokens = normKana ? normKana.split(/\s+/).filter(Boolean) : [];
      const normArea = normalizeSearchText(st.area || "");
      const areasVals = st.areas && typeof st.areas === "object" ? Object.values(st.areas) : [];
      const normAreas = [];
      for (let j = 0; j < areasVals.length; j++) {
        const na = normalizeSearchText(areasVals[j]);
        if (na) normAreas.push(na);
      }
      index[i] = {
        st,
        idx: i,
        len: nameStr.length,
        normName,
        baseName,
        normNames,
        baseNames,
        kanaTokens,
        normKana,
        normArea,
        normAreas
      };
    }
    return index;
  }

  function scoreIndexedStation(entry, q) {
    if (entry.normName === q) return 0;
    if (entry.baseName === q) return 1;
    if (entry.normNames.includes(q) || entry.baseNames.includes(q)) return 2;
    if (entry.kanaTokens.length > 0 && entry.kanaTokens[0] === q) return 3;
    if (entry.kanaTokens.includes(q)) return 4;
    if (entry.normName.startsWith(q)) return 5;
    if (entry.normNames.some((v) => v.startsWith(q))) return 6;
    if (entry.kanaTokens.length > 0 && entry.kanaTokens[0].startsWith(q)) return 7;
    if (entry.kanaTokens.some((t) => t.startsWith(q))) return 8;
    if (entry.normName.includes(q)) return 9;
    if (entry.normNames.some((v) => v.includes(q))) return 10;
    if (entry.normKana.includes(q)) return 11;
    if (entry.normArea.includes(q) || entry.normAreas.some((v) => v.includes(q))) return 12;
    return -1;
  }

  function filterAndRankStations(stationIndex, stations, query) {
    const list = Array.isArray(stations) ? stations : [];
    const q = normalizeSearchText(query);
    if (!q) return list;
    const index = Array.isArray(stationIndex) && stationIndex.length === list.length
      ? stationIndex
      : buildStationSearchIndex(list);
    const hits = [];
    for (let i = 0; i < index.length; i++) {
      const entry = index[i];
      const score = scoreIndexedStation(entry, q);
      if (score >= 0) {
        hits.push({ entry, score });
      }
    }
    hits.sort((a, b) => a.score - b.score || a.entry.len - b.entry.len || a.entry.idx - b.entry.idx);
    return hits.map((h) => h.entry.st);
  }

  function createSearchStateManager(options = {}) {
    const storage = options.storage !== undefined ? options.storage : getDefaultStorage();

    function sanitizeState(raw) {
      if (!raw || typeof raw !== "object") return {};
      const next = {};
      if (typeof raw.from === "string" && raw.from.trim()) {
        next.from = raw.from.trim();
      }
      if (typeof raw.fromName === "string" && raw.fromName.trim()) {
        next.fromName = raw.fromName.trim();
      }
      if (typeof raw.to === "string" && raw.to.trim()) {
        next.to = raw.to.trim();
      }
      if (typeof raw.toName === "string" && raw.toName.trim()) {
        next.toName = raw.toName.trim();
      }
      if (Array.isArray(raw.via)) {
        next.via = normalizeViaList(raw.via, next.from || "", next.to || "", () => true, MAX_VIA_STATIONS);
      }
      if (typeof raw.useToeiFreePass === "boolean") {
        next.useToeiFreePass = raw.useToeiFreePass;
      }
      if (typeof raw.accessibleTransfer === "boolean") {
        next.accessibleTransfer = raw.accessibleTransfer;
      }
      if (typeof raw.includeToeiBus === "boolean") {
        next.includeToeiBus = raw.includeToeiBus;
      }
      return next;
    }

    function loadState() {
      const raw = safeReadJson(storage, SEARCH_STATE_STORAGE_KEY);
      return sanitizeState(raw);
    }

    function saveState(nextState) {
      const current = loadState();
      const incoming = sanitizeState(nextState);
      const merged = { ...current, ...incoming };
      if (merged.from && merged.to && merged.from === merged.to) {
        merged.from = current.from;
        merged.fromName = current.fromName;
        merged.to = current.to;
        merged.toName = current.toName;
      }
      if (Array.isArray(merged.via)) {
        merged.via = normalizeViaList(merged.via, merged.from || "", merged.to || "", () => true, MAX_VIA_STATIONS);
      }
      safeWriteJson(storage, SEARCH_STATE_STORAGE_KEY, merged);
      return merged;
    }

    function clearState() {
      safeRemoveKey(storage, SEARCH_STATE_STORAGE_KEY);
      return {};
    }

    return {
      loadState,
      saveState,
      clearState
    };
  }

  const exported = {
    ROUTE_HISTORY_STORAGE_KEY,
    SEARCH_STATE_STORAGE_KEY,
    FAVORITE_VIA_STORAGE_KEY,
    MAX_ROUTE_HISTORY_ITEMS,
    MAX_VIA_STATIONS,
    MAX_FAVORITE_VIA_STATIONS,
    normalizeViaList,
    formatRouteLabel,
    createRouteHistoryManager,
    createFavoriteViaManager,
    createSearchStateManager,
    normalizeSearchText,
    buildStationSearchIndex,
    filterAndRankStations
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.RouteHistoryManagerFactory = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
