/**
 * history.js よく使う区間・検索履歴マネージャー 単体テスト
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  ROUTE_HISTORY_STORAGE_KEY,
  SEARCH_STATE_STORAGE_KEY,
  FAVORITE_VIA_STORAGE_KEY,
  createRouteHistoryManager,
  createFavoriteViaManager,
  createSearchStateManager,
  normalizeSearchText,
  buildStationSearchIndex,
  filterAndRankStations
} = require("../history.js");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    }
  };
}

function runTests() {
  const validStations = new Map([
    ["musashi_koganei", "武蔵小金井"],
    ["roppongi", "六本木"],
    ["shinjuku", "新宿"],
    ["kanda", "神田"],
    ["asakusa", "浅草"],
    ["otemachi", "大手町"]
  ]);
  const getStationName = (id) => validStations.get(id) || id;

  const storage = createMemoryStorage();
  const manager = createRouteHistoryManager({
    storage,
    maxItems: 3,
    isValidStationId: (id) => validStations.has(id)
  });

  // 1) Empty initially
  assert.deepStrictEqual(manager.loadHistory(), []);

  // 2) Rejects same-station or invalid station IDs
  manager.recordSearch("shinjuku", "shinjuku", 100);
  manager.recordSearch("unknown_station", "shinjuku", 101);
  manager.recordSearch("", "shinjuku", 102);
  assert.deepStrictEqual(manager.loadHistory(), []);

  // 3) Records and orders newest-first
  manager.recordSearch("musashi_koganei", "roppongi", 1000);
  manager.recordSearch("shinjuku", "kanda", 2000);
  assert.deepStrictEqual(
    manager.loadHistory().map((x) => `${x.from}->${x.to}`),
    ["shinjuku->kanda", "musashi_koganei->roppongi"]
  );

  // 4) Deduplicates and promotes existing pair to top
  manager.recordSearch("musashi_koganei", "roppongi", 3000);
  assert.deepStrictEqual(
    manager.loadHistory().map((x) => `${x.from}->${x.to}`),
    ["musashi_koganei->roppongi", "shinjuku->kanda"]
  );

  // 5) Enforces maxItems cap
  manager.recordSearch("kanda", "asakusa", 4000);
  manager.recordSearch("asakusa", "otemachi", 5000);
  assert.deepStrictEqual(
    manager.loadHistory().map((x) => `${x.from}->${x.to}`),
    ["asakusa->otemachi", "kanda->asakusa", "musashi_koganei->roppongi"]
  );

  // 6) Merges history + presets without duplicate pairs
  const presets = [
    { from: "musashi_koganei", to: "roppongi", label: "武蔵小金井 → 六本木" },
    { from: "musashi_koganei", to: "asakusa", label: "武蔵小金井 → 浅草" }
  ];
  const merged = manager.buildQuickQueries(presets, getStationName);
  assert.strictEqual(merged.length, 4);
  assert.deepStrictEqual(
    merged.map((m) => ({ from: m.from, to: m.to, isHistory: m.isHistory, label: m.label })),
    [
      { from: "asakusa", to: "otemachi", isHistory: true, label: "浅草 → 大手町" },
      { from: "kanda", to: "asakusa", isHistory: true, label: "神田 → 浅草" },
      { from: "musashi_koganei", to: "roppongi", isHistory: true, label: "武蔵小金井 → 六本木" },
      { from: "musashi_koganei", to: "asakusa", isHistory: false, label: "武蔵小金井 → 浅草" }
    ]
  );

  // 7) Handles corrupted storage safely and clears cleanly
  storage.setItem(ROUTE_HISTORY_STORAGE_KEY, "{broken json");
  assert.deepStrictEqual(manager.loadHistory(), []);

  storage.setItem(
    ROUTE_HISTORY_STORAGE_KEY,
    JSON.stringify([
      { from: "bad", to: "roppongi", updatedAt: 1 },
      { from: "shinjuku", to: "kanda", updatedAt: 2 },
      { from: "shinjuku", to: "kanda", updatedAt: 1 }
    ])
  );
  assert.deepStrictEqual(manager.loadHistory(), [{ from: "shinjuku", to: "kanda", via: [], updatedAt: 2 }]);

  // 7b) Via history entries: separate dedup keys by via list, format labels with via, clean invalid vias
  manager.clearHistory();
  manager.recordSearch("musashi_koganei", "roppongi", 1000);
  manager.recordSearch("musashi_koganei", "roppongi", ["shinjuku", "bad_id", "musashi_koganei", "kanda", "shinjuku"], 2000);
  const viaHistory = manager.loadHistory();
  assert.strictEqual(viaHistory.length, 2);
  assert.deepStrictEqual(viaHistory[0], {
    from: "musashi_koganei",
    to: "roppongi",
    via: ["shinjuku", "kanda"],
    updatedAt: 2000
  });
  const quickWithVia = manager.buildQuickQueries(presets, getStationName);
  assert.strictEqual(quickWithVia[0].label, "武蔵小金井 → (経由: 新宿・神田) → 六本木");
  assert.deepStrictEqual(quickWithVia[0].via, ["shinjuku", "kanda"]);

  manager.clearHistory();
  assert.deepStrictEqual(manager.loadHistory(), []);

  // 8) SearchStateManager saves, loads, sanitizes, and preserves valid station pair + via list
  const stateManager = createSearchStateManager({ storage });
  assert.deepStrictEqual(stateManager.loadState(), {});
  stateManager.saveState({
    from: "tokyo",
    fromName: "東京",
    to: "shinjuku",
    toName: "新宿",
    via: ["kanda", "tokyo", "shinjuku", "ueno", "kanda", "otemachi", "asakusa"],
    useToeiFreePass: false,
    accessibleTransfer: false,
    includeToeiBus: true
  });
  assert.deepStrictEqual(stateManager.loadState(), {
    from: "tokyo",
    fromName: "東京",
    to: "shinjuku",
    toName: "新宿",
    via: ["kanda", "ueno", "otemachi"],
    useToeiFreePass: false,
    accessibleTransfer: false,
    includeToeiBus: true
  });
  storage.setItem(SEARCH_STATE_STORAGE_KEY, "{broken");
  assert.deepStrictEqual(stateManager.loadState(), {});
  stateManager.clearState();

  // 8b) FavoriteViaManager: max 5 cap, toggle, remove, invalid ID guard, corrupted JSON tolerance
  const favManager = createFavoriteViaManager({
    storage,
    isValidStationId: (id) => validStations.has(id)
  });
  assert.deepStrictEqual(favManager.loadFavorites(), []);
  favManager.addFavorite("unknown_station");
  assert.deepStrictEqual(favManager.loadFavorites(), []);
  favManager.addFavorite("shinjuku");
  favManager.addFavorite("kanda");
  favManager.addFavorite("asakusa");
  favManager.addFavorite("otemachi");
  favManager.addFavorite("roppongi");
  favManager.addFavorite("musashi_koganei"); // 6th pushes oldest out, keeping max 5
  assert.strictEqual(favManager.loadFavorites().length, 5);
  assert.deepStrictEqual(favManager.loadFavorites(), ["kanda", "asakusa", "otemachi", "roppongi", "musashi_koganei"]);
  favManager.toggleFavorite("kanda");
  assert.deepStrictEqual(favManager.loadFavorites(), ["asakusa", "otemachi", "roppongi", "musashi_koganei"]);
  favManager.toggleFavorite("shinjuku");
  assert.deepStrictEqual(favManager.loadFavorites(), ["asakusa", "otemachi", "roppongi", "musashi_koganei", "shinjuku"]);
  favManager.removeFavorite("otemachi");
  assert.deepStrictEqual(favManager.loadFavorites(), ["asakusa", "roppongi", "musashi_koganei", "shinjuku"]);
  storage.setItem(FAVORITE_VIA_STORAGE_KEY, "{broken");
  assert.deepStrictEqual(favManager.loadFavorites(), []);
  favManager.clearFavorites();

  // 9) Station search ranking + Katakana normalization on full 9,043-station dataset
  const transit = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "transit-data.json"), "utf-8"));
  const searchIndex = buildStationSearchIndex(transit.stations);
  assert.strictEqual(normalizeSearchText("トウキョウ"), "とうきょう");
  assert.strictEqual(normalizeSearchText("ﾄｳｷｮｳ"), "とうきょう");

  const tokyoMatches = filterAndRankStations(searchIndex, transit.stations, "東京");
  assert.strictEqual(tokyoMatches[0].id, "tokyo");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "トウキョウ")[0].id, "tokyo");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "ﾄｳｷｮｳ")[0].id, "tokyo");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "Tokyo")[0].id, "tokyo");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "上野")[0].id, "ueno");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "池袋")[0].id, "ikebukuro");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "新宿")[0].id, "shinjuku");
  assert.strictEqual(filterAndRankStations(searchIndex, transit.stations, "品川")[0].id, "shinagawa");

  const bigSightIdx = tokyoMatches.findIndex((s) => s.id === "tokyo_big_sight");
  const shibuyaIdx = tokyoMatches.findIndex((s) => s.id === "shibuya");
  assert(bigSightIdx > 0 && (shibuyaIdx === -1 || bigSightIdx < shibuyaIdx), "area match must rank after station name match");

  console.log("✅ history.js 検索履歴・状態永続化・駅ランキング単体テスト PASS");
}

runTests();
