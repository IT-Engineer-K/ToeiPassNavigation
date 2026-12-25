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
  const routerViaCode = fs.readFileSync(path.join(rootDir, "router-via.js"), "utf-8");
  const sandbox = { console, Map, Set, Uint8Array, Array, Object, Math, Infinity };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${dataCode}\n${routerCode}\n${routerViaCode}\nthis.__EXPORTS = { searchRoutes, searchRoutesThrough, normalizeViaStationIds, evaluatePath, calculateOperatorFare, buildCompiledGraph };`,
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
  assert(stBundle.count >= 1900 && stBundle.count <= 2100, `Expected Kanto 1都6県 ~1960 stations, got ${stBundle.count}`);
  assert(stBundle.stations[0].names && stBundle.stations[0].names.en, "api/v1/stations.json must retain 5-language names");
  console.log(`✅ 5言語マップ (names / areas / barrierFrees / dirHints) 保持検証 PASS (${stBundle.count}駅)`);
}

function testKantoAndNationwideData() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const bundle = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  assert(bundle.stations.length >= 1900 && bundle.stations.length <= 2100, `Unexpected Kanto station count: ${bundle.stations.length}`);
  assert(Object.keys(bundle.operators).length >= 45, `Expected >= 45 Kanto operators, got ${Object.keys(bundle.operators).length}`);
  assert(Object.keys(bundle.lines).length >= 145, `Expected >= 145 Kanto lines, got ${Object.keys(bundle.lines).length}`);

  const seenIds = new Set();
  const seenNames = new Set();
  for (const st of bundle.stations) {
    assert(st.kana && st.kana.trim().length > 0, `Station ${st.id} missing kana`);
    assert(!seenIds.has(st.id), `Duplicate station id: ${st.id}`);
    assert(!seenNames.has(st.name), `Duplicate station name: ${st.name}`);
    seenIds.add(st.id);
    seenNames.add(st.name);
  }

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

  // 1. TOEI_MITA 新高島平
  const shinTakashimadaira = bundle.stations.find((s) => s.id === "shin_takashimadaira");
  assert(shinTakashimadaira && shinTakashimadaira.name === "新高島平", "shin_takashimadaira must exist");
  const mitaEdges = bundle.edges.filter((e) => e.line === "TOEI_MITA");
  const hasMita = (a, b) => mitaEdges.some((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a));
  assert(hasMita("nishidai", "takashimadaira"), "nishidai-takashimadaira on TOEI_MITA");
  assert(hasMita("takashimadaira", "shin_takashimadaira"), "takashimadaira-shin_takashimadaira on TOEI_MITA");
  assert(hasMita("shin_takashimadaira", "nishi_takashimadaira"), "shin_takashimadaira-nishi_takashimadaira on TOEI_MITA");
  assert(!hasMita("takashimadaira", "nishi_takashimadaira"), "direct takashimadaira-nishi_takashimadaira must not exist");

  // 2. TOEI_ASAKUSA 西馬込・馬込分離 & TOEI_ARAKAWA 西巣鴨混入解消
  const nishiMagome = bundle.stations.find((s) => s.id === "nishi_magome");
  const magome = bundle.stations.find((s) => s.id === "magome");
  assert(nishiMagome && nishiMagome.name === "西馬込", "nishi_magome must exist");
  assert(magome && magome.name === "馬込", "magome must be separated from 西馬込");
  const asakusaEdges = bundle.edges.filter((e) => e.line === "TOEI_ASAKUSA");
  const hasAsakusa = (a, b) => asakusaEdges.some((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a));
  assert(hasAsakusa("nishi_magome", "magome"), "nishi_magome-magome on TOEI_ASAKUSA");
  assert(hasAsakusa("magome", "nakanobu"), "magome-nakanobu on TOEI_ASAKUSA");
  const arakawaEdges = bundle.edges.filter((e) => e.line === "TOEI_ARAKAWA");
  assert(
    !arakawaEdges.some((e) => (e.from === "nishi_sugamo" && e.to === "shin_koshinzuka") || (e.from === "shin_koshinzuka" && e.to === "nishi_sugamo")),
    "nishi_sugamo must not be on TOEI_ARAKAWA"
  );

  // 3. METRO_FUKUTOSHIN 平和台接続
  const fukuEdges = bundle.edges.filter((e) => e.line === "METRO_FUKUTOSHIN");
  const hasFuku = (a, b) => fukuEdges.some((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a));
  assert(hasFuku("chikatetsu_akatsuka", "heiwadai_2"), "chikatetsu_akatsuka-heiwadai_2 on METRO_FUKUTOSHIN");
  assert(hasFuku("heiwadai_2", "hikawadai"), "heiwadai_2-hikawadai on METRO_FUKUTOSHIN");

  // 4. 全駅連結（孤立駅0）＆JR補完16区間
  const connected = new Set();
  for (const e of bundle.edges) {
    connected.add(e.from);
    connected.add(e.to);
  }
  assert.strictEqual(connected.size, bundle.stations.length, "All stations must be connected (0 isolated)");
  assert.strictEqual(bundle.edges.filter((e) => e.line === "JR_YAMANOTE").length, 31, "JR_YAMANOTE should have 31 edges");

  // 5. 首都圏（1都6県）代表経路・同名異駅・圏外除外テスト
  const byName = new Map(bundle.stations.map((s) => [s.name, s]));
  for (const [fromName, toName] of [
    ["東京", "高崎"],
    ["東京", "宇都宮"],
    ["東京", "水戸"],
    ["東京", "小田原"],
    ["小川町（埼玉）", "東京"],
    ["秩父", "新宿"]
  ]) {
    const f = byName.get(fromName);
    const t = byName.get(toName);
    assert(f && t, `Kanto station pair missing: ${fromName} -> ${toName}`);
    const routes = api.searchRoutes(f.id, t.id, { useToeiFreePass: true, includeToeiBus: true });
    assert(routes.length > 0, `Kanto route failed: ${fromName} -> ${toName}`);
  }
  for (const excludedId of ["osaka", "hakata", "sapporo_2", "nagoya", "atami", "tsuki"]) {
    assert(!bundle.stations.some((s) => s.id === excludedId), `Out-of-area station must be excluded: ${excludedId}`);
  }

  // 6. 最安モード逆転防止 & 都電荒川線・舎人ライナー・都営地下鉄運賃テスト
  for (const [fromId, toId, pass] of [
    ["tokyo", "takasaki", false],
    ["tokyo", "utsunomiya", true],
    ["chichibu", "shinjuku", false]
  ]) {
    const r = api.searchRoutes(fromId, toId, { useToeiFreePass: pass });
    assert(r.length > 0, `Route required for ${fromId} -> ${toId}`);
    const minFare = Math.min(...r.map((x) => x.totalFare));
    const cheapRoute = r.find((x) => x.badges.some((b) => b.text === "安"));
    assert(cheapRoute, `Cheapest badge missing for ${fromId} -> ${toId}`);
    assert.strictEqual(cheapRoute.totalFare, minFare, `Cheapest fare ${cheapRoute.totalFare} > min ${minFare} for ${fromId}->${toId}`);
  }

  assert.strictEqual(api.calculateOperatorFare("TOEI", 5.1, { useToeiFreePass: false, fareType: "ic" }, "TOEI_ARAKAWA"), 168);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 5.1, { useToeiFreePass: false, fareType: "ticket" }, "TOEI_ARAKAWA"), 170);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 1.8, { useToeiFreePass: false, fareType: "ic" }, "TOEI_TONERI"), 168);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 3.5, { useToeiFreePass: false, fareType: "ic" }, "TOEI_TONERI"), 231);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 6.0, { useToeiFreePass: false, fareType: "ticket" }, "TOEI_TONERI"), 290);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 9.0, { useToeiFreePass: false, fareType: "ic" }, "TOEI_TONERI"), 335);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 3.0, { useToeiFreePass: false, fareType: "ic" }, "TOEI_OEDO"), 178);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 12.0, { useToeiFreePass: false, fareType: "ic" }, "TOEI_OEDO"), 272);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 12.0, { useToeiFreePass: false, fareType: "ticket" }, "TOEI_OEDO"), 280);
  assert.strictEqual(api.calculateOperatorFare("TOEI", 30.0, { useToeiFreePass: false, fareType: "ic" }, "TOEI_OEDO"), 430);

  console.log(`✅ 首都圏1都6県特化経路探索テスト PASS (${bundle.stations.length}駅 / ${bundle.edges.length}区間)`);
}

function testSubTenthKmAccumulationPrecision() {
  const operators = {
    TEST_OP: {
      id: "TEST_OP",
      name: "テスト電鉄",
      isFreeWithToeiPass: false,
      badgeColor: "#0284c7",
      fareTable: [
        { maxKm: 3, ic: 150, ticket: 150 },
        { maxKm: 10, ic: 210, ticket: 210 }
      ]
    }
  };
  const lines = {
    L1: { id: "L1", name: "テスト1号線", operator: "TEST_OP", color: "#0284c7", code: "T1" },
    L2: { id: "L2", name: "テスト2号線", operator: "TEST_OP", color: "#0284c7", code: "T2" }
  };
  const stations = [
    { id: "a", name: "駅A", kana: "えきa", area: "テスト", barrierFree: "" },
    { id: "b", name: "駅B", kana: "えきb", area: "テスト", barrierFree: "" },
    { id: "c", name: "駅C", kana: "えきc", area: "テスト", barrierFree: "" },
    { id: "d", name: "駅D", kana: "えきd", area: "テスト", barrierFree: "" }
  ];
  // 1.04 + 1.04 = 2.08 (L1), + 1.04 (L2) = 3.12 -> round1 = 3.1 (> 3.0 -> 210 yen)
  // Per-edge 0.1km rounding would give 1.0 + 1.0 + 1.0 = 3.0 (150 yen)
  const edges = [
    { from: "a", to: "b", line: "L1", minutes: 2, km: 1.04 },
    { from: "b", to: "c", line: "L1", minutes: 2, km: 1.04 },
    { from: "c", to: "d", line: "L2", minutes: 2, km: 1.04 }
  ];
  const dataCode = `
    const OPERATORS = ${JSON.stringify(operators)};
    const LINES = ${JSON.stringify(lines)};
    const STATIONS = ${JSON.stringify(stations)};
    const EDGES = ${JSON.stringify(edges)};
  `;
  const api = createRouterContext(dataCode);
  const routes = api.searchRoutes("a", "d", { useToeiFreePass: false, fareType: "ic" });
  assert(routes.length > 0);
  assert.strictEqual(routes[0].totalKm, 3.1);
  assert.strictEqual(routes[0].totalFare, 210);
  assert.strictEqual(routes[0].segments[0].km, 2.1);
  assert.strictEqual(routes[0].segments[1].km, 1.0);
  assert(routes[0].segments[0].fareLabel.includes("(3.1km)"), `Expected 3.1km label, got ${routes[0].segments[0].fareLabel}`);
  console.log("✅ 0.01km高精度合算＆UI 0.1km丸めテスト PASS");
}

function testSearchRoutesThrough() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const bundle = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  const dataCode = `
    const OPERATORS = ${JSON.stringify(bundle.operators)};
    const LINES = ${JSON.stringify(bundle.lines)};
    const STATIONS = ${JSON.stringify(bundle.stations)};
    const EDGES = ${JSON.stringify(bundle.edges)};
  `;
  const api = createRouterContext(dataCode);
  const opts = { useToeiFreePass: true, accessibleTransfer: true, includeToeiBus: true, baseTimeMinutes: 9 * 60 };

  // 1) Empty / invalid / duplicate / endpoint via falls back cleanly to searchRoutes
  const direct = api.searchRoutes("musashi_koganei", "roppongi", opts);
  const viaEmpty = api.searchRoutesThrough("musashi_koganei", "roppongi", [], opts);
  const viaGuarded = api.searchRoutesThrough(
    "musashi_koganei",
    "roppongi",
    ["", "musashi_koganei", "roppongi", "nonexistent_station_xyz"],
    opts
  );
  assert.strictEqual(viaEmpty.length, direct.length);
  assert.strictEqual(viaGuarded.length, direct.length);
  assert.strictEqual(viaEmpty[0].totalFare, direct[0].totalFare);
  assert.strictEqual(viaGuarded[0].totalMinutes, direct[0].totalMinutes);

  // 2) Single via station visits via in order and computes end-to-end totals
  const viaTokyo = api.searchRoutesThrough("musashi_koganei", "roppongi", ["tokyo"], opts);
  assert(viaTokyo.length > 0, "Route via Tokyo must succeed");
  for (const r of viaTokyo) {
    const allStops = r.segments.flatMap((s) => s.stops.map((st) => st.id));
    assert(allStops.includes("tokyo"), "Route must pass through tokyo");
    assert.deepStrictEqual(Array.from(r.viaStationIds), ["tokyo"]);
    let marginWaits = 0;
    for (let si = 0; si < r.segments.length - 1; si++) {
      if (r.segments[si].lineId !== "TRANSFER_WALK_LINE" && r.segments[si + 1].lineId !== "TRANSFER_WALK_LINE") {
        marginWaits++;
      }
    }
    assert.strictEqual(r.totalMinutes, r.rideMinutes + marginWaits * r.transferMargin);
  }

  // 3) Multiple via stations (up to 3, 4th capped) visited in order
  const viaMulti = api.searchRoutesThrough(
    "musashi_koganei",
    "asakusa",
    ["shinjuku", "shinjuku", "kanda", "ueno", "tokyo"],
    opts
  );
  assert(viaMulti.length > 0, "Multi-via route must succeed");
  assert.deepStrictEqual(Array.from(viaMulti[0].viaStationIds), ["shinjuku", "kanda", "ueno"]);
  const orderedStops = viaMulti[0].segments.flatMap((s) => s.stops.map((st) => st.id));
  const idxShinjuku = orderedStops.indexOf("shinjuku");
  const idxKanda = orderedStops.indexOf("kanda", idxShinjuku);
  const idxUeno = orderedStops.indexOf("ueno", idxKanda);
  assert(idxShinjuku >= 0 && idxKanda > idxShinjuku && idxUeno > idxKanda, "Via stations must be visited in sequence");

  // 4) Toei Free Pass applies across via legs
  const toeiViaFree = api.searchRoutesThrough("shinjuku", "asakusa", ["roppongi"], { useToeiFreePass: true, includeToeiBus: false });
  assert(toeiViaFree.length > 0);
  assert.strictEqual(toeiViaFree[0].totalFare, 0, "Toei-only via route must be 0 yen with Toei pass");
  const toeiViaPaid = api.searchRoutesThrough("shinjuku", "asakusa", ["roppongi"], { useToeiFreePass: false, includeToeiBus: false });
  assert(toeiViaPaid.length > 0 && toeiViaPaid[0].totalFare > 0, "Toei-only via route must cost > 0 without pass");

  console.log("✅ searchRoutesThrough (途中駅経由・重複/無効ガード・最大3駅・運賃通算) テスト PASS");
}

function testRouteAuditBugFixes() {
  const transitPath = path.join(rootDir, "transit-data.json");
  const bundle = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  const dataCode = `
    const OPERATORS = ${JSON.stringify(bundle.operators)};
    const LINES = ${JSON.stringify(bundle.lines)};
    const STATIONS = ${JSON.stringify(bundle.stations)};
    const EDGES = ${JSON.stringify(bundle.edges)};
  `;
  const api = createRouterContext(dataCode);

  // Bug 1: No fictional Tama Toei Bus edges, and consecutive TOEI_BUS_MAIN hops never merge
  const busEdges = bundle.edges.filter((e) => e.line === "TOEI_BUS_MAIN");
  assert(
    !busEdges.some((e) => e.from === "hanakoganei" || e.to === "hanakoganei" || e.from === "musashi_koganei" || e.to === "musashi_koganei" || e.from === "kodaira" || e.to === "kodaira"),
    "TOEI_BUS_MAIN must not contain fictional Tama edges"
  );
  const musashiKitSenju = api.searchRoutes("musashi_koganei", "kita_senju", { useToeiFreePass: true, includeToeiBus: true });
  assert(musashiKitSenju.length > 0);
  assert(!musashiKitSenju[0].segments.some((s) => s.lineId === "TOEI_BUS_MAIN" && (s.from === "musashi_koganei" || s.to === "hanakoganei")), "Cheapest musashi_koganei->kita_senju must not start with fictional Toei bus");

  const multiBusEval = api.evaluatePath([
    { from: "shinjuku_sanchome", to: "harajuku", line: "TOEI_BUS_MAIN", minutes: 14, km: 2.5 },
    { from: "harajuku", to: "shibuya", line: "TOEI_BUS_MAIN", minutes: 8, km: 1.4 },
    { from: "shibuya", to: "roppongi", line: "TOEI_BUS_MAIN", minutes: 15, km: 3.2 }
  ], { useToeiFreePass: false, accessibleTransfer: false });
  assert.strictEqual(multiBusEval.segments.length, 3, "Consecutive TOEI_BUS_MAIN hops must stay separate segments");
  assert.strictEqual(multiBusEval.transferCount, 2);

  // Bug 2: Via U-turns must not collapse into self-loops (jimbocho->jimbocho) or hide turnaround
  const shinjukuOtemachiAsakusa = api.searchRoutesThrough("shinjuku", "asakusa", ["otemachi"], { useToeiFreePass: true, includeToeiBus: true });
  assert(shinjukuOtemachiAsakusa.length > 0);
  for (const r of shinjukuOtemachiAsakusa) {
    for (const seg of r.segments) {
      assert.notStrictEqual(seg.from, seg.to, `Self-loop segment detected: ${seg.lineId}:${seg.from}->${seg.to}`);
    }
  }
  const shibuyaEbisuRoppongi = api.searchRoutesThrough("shibuya", "roppongi", ["ebisu"], { useToeiFreePass: true, includeToeiBus: true });
  assert(shibuyaEbisuRoppongi.length > 0);
  for (const r of shibuyaEbisuRoppongi) {
    for (const seg of r.segments) {
      assert.notStrictEqual(seg.from, seg.to, `Self-loop segment detected: ${seg.lineId}:${seg.from}->${seg.to}`);
    }
  }

  // Bug 3: TRANSFER_WALK_LINE must not double-count transfers/margins or chain 2+ walk hops
  const ojiToWaseda = api.searchRoutes("oji_ekimae", "waseda", { useToeiFreePass: true, accessibleTransfer: true, includeToeiBus: false });
  assert(ojiToWaseda.length > 0);
  const walkAndMetro = ojiToWaseda.find((r) =>
    r.segments.some((s) => s.lineId === "METRO_NAMBOKU") && r.segments.some((s) => s.lineId === "METRO_TOZAI")
  );
  if (walkAndMetro) {
    assert.strictEqual(walkAndMetro.transferCount, 1, `Expected 1 transit transfer for oji_ekimae->waseda, got ${walkAndMetro.transferCount}`);
  }
  const otemachiTakara = api.searchRoutes("otemachi", "takara_cho", { useToeiFreePass: true, includeToeiBus: false });
  assert(otemachiTakara.length > 0);
  for (const r of otemachiTakara) {
    for (let i = 0; i < r.segments.length - 1; i++) {
      assert(
        !(r.segments[i].lineId === "TRANSFER_WALK_LINE" && r.segments[i + 1].lineId === "TRANSFER_WALK_LINE"),
        "Consecutive TRANSFER_WALK_LINE segments must not occur"
      );
    }
  }

  // Bug 4: Short urban Shinkansen must not hijack [早] or [楽]
  for (const [fromId, toId, vias] of [
    ["shibuya", "tokyo", []],
    ["musashi_koganei", "haneda_airport", []],
    ["shinjuku", "asakusa", ["tokyo"]]
  ]) {
    const routes = vias.length > 0
      ? api.searchRoutesThrough(fromId, toId, vias, { useToeiFreePass: true, includeToeiBus: true })
      : api.searchRoutes(fromId, toId, { useToeiFreePass: true, includeToeiBus: true });
    assert(routes.length > 0);
    for (const r of routes) {
      const badgeTexts = (r.badges || []).map((b) => b.text);
      if (badgeTexts.includes("早") || badgeTexts.includes("楽")) {
        assert(
          !r.segments.some((s) => bundle.lines[s.lineId] && bundle.lines[s.lineId].isShinkansen),
          `Short urban Shinkansen hijacked [早]/[楽] for ${fromId}->${toId}`
        );
      }
    }
  }

  // Pruning 3: Single connected component (0 isolated islands)
  const adj = new Map(bundle.stations.map((s) => [s.id, []]));
  for (const e of bundle.edges) {
    adj.get(e.from).push(e.to);
    adj.get(e.to).push(e.from);
  }
  const seen = new Set([bundle.stations[0].id]);
  const q = [bundle.stations[0].id];
  while (q.length) {
    const u = q.shift();
    for (const v of adj.get(u)) if (!seen.has(v)) { seen.add(v); q.push(v); }
  }
  assert.strictEqual(seen.size, bundle.stations.length, "Graph must be a single connected component");

  console.log("✅ 交通ルートバグ修正・単一連結成分回帰テスト PASS");
}

testExistingDatasetAndParity();
testOver42StepsRoute();
testSubTenthKmAccumulationPrecision();
benchmarkScale(1500, 500);
benchmarkScale(9000, 2000);
benchmarkRealisticRailNetwork(100, 90);
testI18nPreservation();
testKantoAndNationwideData();
testSearchRoutesThrough();
testRouteAuditBugFixes();
console.log("🎉 全 JS ルーター＆データパイプラインテスト PASS");
