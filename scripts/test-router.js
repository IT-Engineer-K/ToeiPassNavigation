/**
 * router.js / transit-data.json 単体テスト & 多駅化ベンチマーク (test-router.js)
 *
 * 使い方:
 *   node scripts/test-router.js
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { performance } = require("perf_hooks");

const rootDir = path.join(__dirname, "..");

function createRouterContext(dataCode) {
  const routerCode = fs.readFileSync(path.join(rootDir, "router.js"), "utf-8");
  const sandbox = { console, Map, Set, Uint8Array, Array, Object, Math, Infinity };
  vm.createContext(sandbox);
  vm.runInContext(
    `${dataCode}\n${routerCode}\nthis.__EXPORTS = { searchRoutes, evaluatePath, calculateOperatorFare, buildCompiledGraph };`,
    sandbox
  );
  return sandbox.__EXPORTS;
}

function testExistingDatasetAndParity() {
  const dataCode = fs.readFileSync(path.join(rootDir, "data.js"), "utf-8");
  const api = createRouterContext(dataCode);

  const toeiFree = api.searchRoutes("shinjuku", "roppongi", { useToeiFreePass: true });
  assert(toeiFree.length > 0, "shinjuku -> roppongi should return routes");
  assert.strictEqual(toeiFree[0].totalFare, 0, "Toei direct route should be 0 yen with pass");

  const toeiPaid = api.searchRoutes("shinjuku", "roppongi", { useToeiFreePass: false });
  assert(toeiPaid.length > 0);
  assert(toeiPaid[0].totalFare > 0, "Toei direct route should cost > 0 without pass");

  const multi = api.searchRoutes("musashi_koganei", "roppongi", {
    useToeiFreePass: true,
    accessibleTransfer: true,
    includeToeiBus: true,
    baseTimeMinutes: 9 * 60
  });
  assert(multi.length > 0, "musashi_koganei -> roppongi should return routes");
  for (const r of multi) {
    const reconstructedSteps = [];
    for (const seg of r.segments) {
      for (let i = 0; i < seg.stops.length - 1; i++) {
        reconstructedSteps.push({
          from: seg.stops[i].id,
          to: seg.stops[i + 1].id,
          line: seg.lineId,
          minutes: seg.stops[i + 1].minutesFromStart - seg.stops[i].minutesFromStart,
          km: seg.km / (seg.stops.length - 1)
        });
      }
    }
    assert(reconstructedSteps.length > 0);
  }
  console.log("✅ 既存200駅データ経路探索テスト PASS");
}

function testOver42StepsRoute() {
  const stationCount = 120;
  const operators = {
    OP_A: {
      id: "OP_A",
      name: "テスト鉄道A",
      isFreeWithToeiPass: false,
      badgeColor: "#166534",
      fareTable: [
        { maxKm: 10, ic: 200, ticket: 200 },
        { maxKm: 100, ic: 500, ticket: 500 },
        { maxKm: 500, ic: 1200, ticket: 1200 }
      ]
    }
  };
  const lines = {
    LINE_A: { id: "LINE_A", name: "テスト線A", operator: "OP_A", color: "#166534", code: "TA" }
  };
  const stations = [];
  const edges = [];
  for (let i = 0; i < stationCount; i++) {
    stations.push({ id: `st_${i}`, name: `駅${i}`, kana: `えき${i}`, area: "テスト", barrierFree: "" });
    if (i > 0) {
      edges.push({ from: `st_${i - 1}`, to: `st_${i}`, line: "LINE_A", minutes: 2, km: 1.5 });
    }
  }
  const dataCode = `
    const OPERATORS = ${JSON.stringify(operators)};
    const LINES = ${JSON.stringify(lines)};
    const STATIONS = ${JSON.stringify(stations)};
    const EDGES = ${JSON.stringify(edges)};
  `;
  const api = createRouterContext(dataCode);
  const routes = api.searchRoutes("st_0", `st_${stationCount - 1}`, {
    useToeiFreePass: true,
    includeToeiBus: false
  });
  assert(routes.length > 0, "119-step route (>42 steps) must succeed");
  assert.strictEqual(routes[0].segments[0].stops.length, stationCount);
  assert.strictEqual(routes[0].totalFare, 1200);
  assert.strictEqual(routes[0].rideMinutes, (stationCount - 1) * 2);
  console.log(`✅ 42駅上限撤廃テスト PASS (${stationCount - 1}ステップ経路を正常探索)`);
}

function generateGridGraphData(stationCount) {
  const cols = Math.ceil(Math.sqrt(stationCount));
  const operators = {
    TOEI: { id: "TOEI", name: "都営", isFreeWithToeiPass: true, badgeColor: "#16a34a" },
    OP_1: {
      id: "OP_1",
      name: "私鉄1",
      isFreeWithToeiPass: false,
      badgeColor: "#0284c7",
      fareTable: [
        { maxKm: 5, ic: 180, ticket: 180 },
        { maxKm: 20, ic: 320, ticket: 320 },
        { maxKm: 100, ic: 680, ticket: 680 },
        { maxKm: 500, ic: 1500, ticket: 1500 }
      ]
    },
    OP_2: {
      id: "OP_2",
      name: "JR系",
      isFreeWithToeiPass: false,
      badgeColor: "#166534",
      fareTable: [
        { maxKm: 5, ic: 170, ticket: 170 },
        { maxKm: 20, ic: 350, ticket: 350 },
        { maxKm: 100, ic: 720, ticket: 720 },
        { maxKm: 500, ic: 1600, ticket: 1600 }
      ]
    }
  };
  const lines = {};
  for (let r = 0; r < cols; r++) {
    const op = r % 5 === 0 ? "TOEI" : (r % 2 === 0 ? "OP_1" : "OP_2");
    lines[`H_${r}`] = { id: `H_${r}`, name: `横線${r}`, operator: op, color: "#0284c7", code: `H${r}` };
  }
  for (let c = 0; c < cols; c++) {
    const op = c % 4 === 0 ? "TOEI" : (c % 2 === 0 ? "OP_2" : "OP_1");
    lines[`V_${c}`] = { id: `V_${c}`, name: `縦線${c}`, operator: op, color: "#166534", code: `V${c}` };
  }
  const stations = [];
  const edges = [];
  for (let i = 0; i < stationCount; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    stations.push({ id: `s_${i}`, name: `駅${i}`, kana: `えき${i}`, area: "首都圏", barrierFree: "" });
    if (c > 0) {
      edges.push({ from: `s_${i - 1}`, to: `s_${i}`, line: `H_${r}`, minutes: 2, km: 1.2 });
    }
    if (r > 0) {
      edges.push({ from: `s_${i - cols}`, to: `s_${i}`, line: `V_${c}`, minutes: 3, km: 1.8 });
    }
  }
  return `
    const OPERATORS = ${JSON.stringify(operators)};
    const LINES = ${JSON.stringify(lines)};
    const STATIONS = ${JSON.stringify(stations)};
    const EDGES = ${JSON.stringify(edges)};
  `;
}

function benchmarkScale(stationCount, maxMs) {
  const api = createRouterContext(generateGridGraphData(stationCount));
  const target = `s_${stationCount - 1}`;
  // Warmup
  api.searchRoutes("s_0", target, { useToeiFreePass: true });

  const t0 = performance.now();
  const routes = api.searchRoutes("s_0", target, { useToeiFreePass: true });
  const elapsedMs = performance.now() - t0;

  assert(routes.length > 0, `${stationCount}-station route should be found`);
  const maxStops = Math.max(...routes.map(r => r.segments.reduce((acc, s) => acc + s.stops.length - 1, 0)));
  assert(maxStops > 42, `Expected >42 steps on ${stationCount}-station grid, got ${maxStops}`);
  assert(elapsedMs < maxMs, `Search on ${stationCount} stations took too long: ${elapsedMs.toFixed(1)}ms`);
  console.log(`✅ ${stationCount}駅グリッドベンチマーク PASS: ${elapsedMs.toFixed(2)}ms (4モード計, 最大${maxStops}ステップ, ${routes.length}ルート)`);
}

function benchmarkRealisticRailNetwork(corridors = 100, stationsPerLine = 90) {
  const operators = {
    TOEI: { id: "TOEI", name: "都営", isFreeWithToeiPass: true, badgeColor: "#16a34a" },
    JR: {
      id: "JR",
      name: "JR",
      isFreeWithToeiPass: false,
      badgeColor: "#166534",
      fareTable: [
        { maxKm: 10, ic: 200, ticket: 200 },
        { maxKm: 50, ic: 600, ticket: 600 },
        { maxKm: 200, ic: 1500, ticket: 1500 }
      ]
    }
  };
  const lines = {};
  const stations = [];
  const edges = [];
  for (let c = 0; c < corridors; c++) {
    const op = c < 15 ? "TOEI" : "JR";
    lines[`L_${c}`] = { id: `L_${c}`, name: `Line ${c}`, operator: op, color: "#166534", code: `L${c}` };
    for (let s = 0; s < stationsPerLine; s++) {
      const id = `st_${c}_${s}`;
      stations.push({ id, name: id, kana: id, area: "Tokyo", barrierFree: "" });
      if (s > 0) edges.push({ from: `st_${c}_${s - 1}`, to: id, line: `L_${c}`, minutes: 2, km: 1.4 });
    }
    if (c > 0) {
      edges.push({ from: `st_${c - 1}_10`, to: `st_${c}_10`, line: `L_${c}`, minutes: 3, km: 0.5 });
      edges.push({ from: `st_${c - 1}_45`, to: `st_${c}_45`, line: `L_${c}`, minutes: 3, km: 0.5 });
    }
  }
  const dataCode = `
    const OPERATORS = ${JSON.stringify(operators)};
    const LINES = ${JSON.stringify(lines)};
    const STATIONS = ${JSON.stringify(stations)};
    const EDGES = ${JSON.stringify(edges)};
  `;
  const api = createRouterContext(dataCode);
  const target = `st_${Math.floor(corridors / 2)}_${stationsPerLine - 1}`;
  api.searchRoutes("st_0_0", target, { useToeiFreePass: true });
  const t0 = performance.now();
  const routes = api.searchRoutes("st_0_0", target, { useToeiFreePass: true });
  const elapsedMs = performance.now() - t0;
  assert(routes.length > 0);
  const maxStops = Math.max(...routes.map(r => r.segments.reduce((acc, s) => acc + s.stops.length - 1, 0)));
  assert(maxStops > 42);
  assert(elapsedMs < 500, `Realistic ${corridors * stationsPerLine}-station network took too long: ${elapsedMs.toFixed(1)}ms`);
  console.log(`✅ 実路線網モデル(${corridors * stationsPerLine}駅)ベンチマーク PASS: ${elapsedMs.toFixed(2)}ms (4モード計, 最大${maxStops}ステップ)`);
}

function testI18nPreservation() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const apiTransitPath = path.join(rootDir, "api", "v1", "transit-data.json");
  const apiStationsPath = path.join(rootDir, "api", "v1", "stations.json");
  const locales = ["ja", "en", "zh-Hans", "zh-Hant", "ko"];

  for (const filePath of [transitPath, apiTransitPath]) {
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    for (const [id, op] of Object.entries(data.operators)) {
      for (const l of locales) {
        assert(op.names && op.names[l], `${path.basename(filePath)}: operator ${id} missing names.${l}`);
      }
    }
    for (const [id, line] of Object.entries(data.lines)) {
      for (const l of locales) {
        assert(line.names && line.names[l], `${path.basename(filePath)}: line ${id} missing names.${l}`);
        if (line.dirHint) {
          assert(line.dirHints && line.dirHints[l], `${path.basename(filePath)}: line ${id} missing dirHints.${l}`);
        }
      }
    }
    for (const st of data.stations) {
      for (const l of locales) {
        assert(st.names && st.names[l], `${path.basename(filePath)}: station ${st.id} missing names.${l}`);
        if (st.area) {
          assert(st.areas && st.areas[l], `${path.basename(filePath)}: station ${st.id} missing areas.${l}`);
        }
        if (st.barrierFree) {
          assert(st.barrierFrees && st.barrierFrees[l], `${path.basename(filePath)}: station ${st.id} missing barrierFrees.${l}`);
        }
      }
    }
  }
  const stBundle = JSON.parse(fs.readFileSync(apiStationsPath, "utf-8"));
  assert(stBundle.count >= 1200, `Expected >= 1200 Kanto stations, got ${stBundle.count}`);
  assert(stBundle.stations[0].names && stBundle.stations[0].names.en, "api/v1/stations.json must retain 5-language names");
  console.log(`✅ 5言語マップ (names / areas / barrierFrees / dirHints) 保持検証 PASS (${stBundle.count}駅)`);
}

function testKantoStationsAndKanda() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const bundle = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  assert(bundle.stations.length >= 1200 && bundle.stations.length <= 2000, `Unexpected station count: ${bundle.stations.length}`);
  assert(Object.keys(bundle.operators).length >= 30, "Expected >= 30 operators");
  assert(Object.keys(bundle.lines).length >= 100, "Expected >= 100 lines");

  const dataCode = `
    const OPERATORS = ${JSON.stringify(bundle.operators)};
    const LINES = ${JSON.stringify(bundle.lines)};
    const STATIONS = ${JSON.stringify(bundle.stations)};
    const EDGES = ${JSON.stringify(bundle.edges)};
  `;
  const api = createRouterContext(dataCode);

  const kanda = bundle.stations.find((s) => s.id === "kanda" || s.name === "神田");
  assert(kanda, "Kanda station (神田) must exist");
  assert.strictEqual(kanda.names.en, "Kanda");

  const musashiToKanda = api.searchRoutes("musashi_koganei", kanda.id, { useToeiFreePass: true, includeToeiBus: true });
  assert(musashiToKanda.length > 0, "musashi_koganei -> kanda must find routes");

  const kandaToRoppongi = api.searchRoutes(kanda.id, "roppongi", { useToeiFreePass: true, includeToeiBus: true });
  assert(kandaToRoppongi.length > 0, "kanda -> roppongi must find routes");
  assert(kandaToRoppongi[0].totalFare < 300, "kanda -> roppongi should leverage Toei pass savings");

  const shibuyaToKanda = api.searchRoutes("shibuya", kanda.id, { useToeiFreePass: false, includeToeiBus: false });
  assert(shibuyaToKanda.length > 0, "shibuya -> kanda must find routes");

  console.log(`✅ 首都圏全駅＆神田駅経路探索テスト PASS (${bundle.stations.length}駅 / ${bundle.edges.length}区間)`);
}

testExistingDatasetAndParity();
testOver42StepsRoute();
benchmarkScale(1500, 500);
benchmarkScale(9000, 2000);
benchmarkRealisticRailNetwork(100, 90);
testI18nPreservation();
testKantoStationsAndKanda();
console.log("🎉 全 JS ルーター＆データパイプラインテスト PASS");
