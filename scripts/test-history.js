/**
 * history.js よく使う区間・検索履歴マネージャー 単体テスト
 */

const assert = require("assert");
const {
  ROUTE_HISTORY_STORAGE_KEY,
  createRouteHistoryManager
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
  assert.deepStrictEqual(manager.loadHistory(), [{ from: "shinjuku", to: "kanda", updatedAt: 2 }]);

  manager.clearHistory();
  assert.deepStrictEqual(manager.loadHistory(), []);

  console.log("✅ history.js 検索履歴マネージャー単体テスト PASS");
}

runTests();
