/**
 * router-list.js 多様複数ルート探索・有界サニティフィルタ・ソート単体テスト
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { performance } = require("perf_hooks");

const rootDir = path.join(__dirname, "..");

function createListRouterContext(bundle) {
  const routerCode = fs.readFileSync(path.join(rootDir, "router.js"), "utf-8");
  const routerViaCode = fs.readFileSync(path.join(rootDir, "router-via.js"), "utf-8");
  const routerListCode = fs.readFileSync(path.join(rootDir, "router-list.js"), "utf-8");
  const dataCode = `
    const OPERATORS = ${JSON.stringify(bundle.operators)};
    const LINES = ${JSON.stringify(bundle.lines)};
    const STATIONS = ${JSON.stringify(bundle.stations)};
    const EDGES = ${JSON.stringify(bundle.edges)};
  `;
  const sandbox = { console, Map, Set, Uint8Array, Int32Array, WeakMap, Array, Object, Math, Infinity, Number, Date, performance };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${dataCode}\n${routerCode}\n${routerViaCode}\n${routerListCode}\nthis.__EXPORTS = { searchRoutes, searchRoutesList, sortRoutesList, filterSanityCandidates };`,
    sandbox
  );
  return sandbox.__EXPORTS;
}

function runTests() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const bundle = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  const api = createListRouterContext(bundle);

  // Warmup graph compilation
  api.searchRoutesList("shinjuku", "asakusa", [], { useToeiFreePass: true, includeToeiBus: true });

  // 1) Diverse multi-candidates for Musashi-Koganei -> Kita-Senju
  const t0 = performance.now();
  const routes = api.searchRoutesList("musashi_koganei", "kita_senju", [], {
    useToeiFreePass: true,
    accessibleTransfer: true,
    includeToeiBus: true,
    baseTimeMinutes: 12 * 60 + 14
  });
  const elapsedMs = performance.now() - t0;

  assert(routes.length >= 5 && routes.length <= 8, `Expected 5-8 diverse routes for musashi_koganei->kita_senju, got ${routes.length}`);
  assert(elapsedMs < 600, `Expected searchRoutesList under 600ms, got ${elapsedMs.toFixed(1)}ms`);

  const sigs = new Set(routes.map((r) => r.signature));
  assert.strictEqual(sigs.size, routes.length, "All returned route signatures must be unique");

  // Default sort must be cheapest (totalFare ASC)
  for (let i = 1; i < routes.length; i++) {
    assert(routes[i - 1].totalFare <= routes[i].totalFare, "Default sort must be fare ascending");
  }

  // All 4 anchor badges must be preserved somewhere in the result set
  const allBadgeTexts = new Set(routes.flatMap((r) => (r.badges || []).map((b) => b.text)));
  for (const badge of ["安", "早", "楽", "標準"]) {
    assert(allBadgeTexts.has(badge), `Anchor badge ${badge} must be preserved`);
  }

  // 2) Shinjuku -> Asakusa must retain multiple alternatives (no strict Pareto collapse to 1)
  const shinjukuAsakusa = api.searchRoutesList("shinjuku", "asakusa", [], {
    useToeiFreePass: true,
    includeToeiBus: false
  });
  assert(shinjukuAsakusa.length >= 3, `Expected >= 3 alternatives for shinjuku->asakusa, got ${shinjukuAsakusa.length}`);

  // 3) Sort options: fastest & easiest
  const byFastest = api.sortRoutesList(routes, "fastest");
  for (let i = 1; i < byFastest.length; i++) {
    assert(byFastest[i - 1].totalMinutes <= byFastest[i].totalMinutes, "Fastest sort must be minutes ascending");
  }
  const byEasiest = api.sortRoutesList(routes, "easiest");
  for (let i = 1; i < byEasiest.length; i++) {
    assert(byEasiest[i - 1].transferCount <= byEasiest[i].transferCount, "Easiest sort must be transferCount ascending");
  }

  // 4) Via station search returns diverse candidates passing through the waypoint
  const viaTokyo = api.searchRoutesList("musashi_koganei", "kita_senju", ["tokyo"], {
    useToeiFreePass: true,
    includeToeiBus: false
  });
  assert(viaTokyo.length >= 3, `Expected >= 3 via-tokyo routes, got ${viaTokyo.length}`);
  for (const r of viaTokyo) {
    const stops = r.segments.flatMap((s) => s.stops.map((st) => st.id));
    assert(stops.includes("tokyo"), "Every via route must pass through tokyo");
  }

  // 5) Bounded sanity filter excludes extreme detour and slower express-surcharge routes while keeping anchors
  const mockPool = [
    { signature: "a1", collapsedSignature: "a1", totalFare: 200, totalMinutes: 30, transferCount: 0, hasExpressSurcharge: false, isAnchor: true },
    { signature: "a2", collapsedSignature: "a2", totalFare: 500, totalMinutes: 20, transferCount: 0, hasExpressSurcharge: false, isAnchor: true },
    { signature: "slower_exp", collapsedSignature: "slower_exp", totalFare: 800, totalMinutes: 25, transferCount: 0, hasExpressSurcharge: true, isAnchor: false },
    { signature: "detour_expensive", collapsedSignature: "detour_expensive", totalFare: 900, totalMinutes: 45, transferCount: 2, hasExpressSurcharge: false, isAnchor: false },
    { signature: "detour_slow", collapsedSignature: "detour_slow", totalFare: 250, totalMinutes: 65, transferCount: 1, hasExpressSurcharge: false, isAnchor: false },
    { signature: "good_mid", collapsedSignature: "good_mid", totalFare: 300, totalMinutes: 25, transferCount: 1, hasExpressSurcharge: false, isAnchor: false }
  ];
  const filtered = api.filterSanityCandidates(mockPool, 8);
  const filteredSigs = filtered.map((r) => r.signature);
  assert(filteredSigs.includes("a1") && filteredSigs.includes("a2"), "Anchors must always stay");
  assert(filteredSigs.includes("good_mid"), "Reasonable alternative must stay");
  assert(!filteredSigs.includes("slower_exp"), "Slower express surcharge route must be filtered");
  assert(!filteredSigs.includes("detour_expensive"), "Extreme expensive & slow detour must be filtered");
  assert(!filteredSigs.includes("detour_slow"), "Extreme slow non-cheaper detour must be filtered");

  assert(!filteredSigs.includes("detour_slow"), "Extreme slow non-cheaper detour must be filtered");

  // 6) Regression: Via U-turn & short urban Shinkansen hijack guards in route list
  for (const [fromId, toId, vias] of [
    ["shinjuku", "asakusa", ["otemachi"]],
    ["shibuya", "roppongi", ["ebisu"]],
    ["shibuya", "tokyo", []],
    ["musashi_koganei", "haneda_airport", []],
    ["shinjuku", "asakusa", ["tokyo"]]
  ]) {
    const list = api.searchRoutesList(fromId, toId, vias, { useToeiFreePass: true, includeToeiBus: true });
    assert(list.length > 0, `Expected routes for ${fromId}->${toId}`);
    for (const r of list) {
      for (const seg of r.segments) {
        assert.notStrictEqual(seg.from, seg.to, `Self-loop in ${fromId}->${toId}: ${seg.lineId}:${seg.from}->${seg.to}`);
      }
      const badgeTexts = (r.badges || []).map((b) => b.text);
      if (badgeTexts.includes("早") || badgeTexts.includes("楽")) {
        assert(
          !r.segments.some((s) => bundle.lines[s.lineId] && bundle.lines[s.lineId].isShinkansen),
          `Short urban Shinkansen hijacked [早]/[楽] in route list for ${fromId}->${toId}`
        );
      }
    }
  }

  console.log(`✅ router-list 多様複数ルート探索(${routes.length}件, ${elapsedMs.toFixed(1)}ms)・ソート・途中駅・サニティフィルタテスト PASS`);
}

runTests();
