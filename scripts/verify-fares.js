/**
 * 主要事業者運賃表 & ゴールデンルート運賃検証スクリプト (verify-fares.js)
 *
 * 使い方:
 *   node scripts/verify-fares.js
 *
 * Phase 2 時点の検証対象:
 *   1. JR東日本(幹線/地方交通線)・私鉄・JR北海道/九州/西日本/四国・全国都市鉄道の2026年12月最新運賃表境界値
 *   2. 武蔵小金井 → 北千住 5経路（公式営業キロ35.3km補正を含むIC/きっぷ）
 *   3. 特定運賃（東京メトロ綾瀬〜北千住・JR新宿〜八王子等）＆加算運賃（京急羽田空港・Osaka Metro夢洲・南海関西空港・JR北海道新千歳空港等）
 *   4. 主要基準区間実路線経路
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT_DIR = path.join(__dirname, "..");

function loadTransitRouter() {
  const transitPath = path.join(ROOT_DIR, "transit-data.json");
  const routerPath = path.join(ROOT_DIR, "router.js");
  const routerListPath = path.join(ROOT_DIR, "router-list.js");
  const data = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  const routerCode = fs.readFileSync(routerPath, "utf-8");
  const routerListCode = fs.readFileSync(routerListPath, "utf-8");

  const sandbox = {
    console, Map, Set, Uint8Array, Int32Array, WeakMap, Array, Object, Math, Infinity, Number, Date
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `const OPERATORS = ${JSON.stringify(data.operators)};\n` +
      `const LINES = ${JSON.stringify(data.lines)};\n` +
      `const STATIONS = ${JSON.stringify(data.stations)};\n` +
      `const EDGES = ${JSON.stringify(data.edges)};\n` +
      `${routerCode}\n` +
      `${routerListCode}\n` +
      `this.__API = { searchRoutes, searchRoutesList, evaluatePath, calculateOperatorFare };`,
    sandbox
  );

  return { data, api: sandbox.__API, sandbox };
}

function findLineRestrictedPath(edges, fromId, toId, allowedLineIds) {
  const allowed = new Set(allowedLineIds);
  const adj = new Map();
  for (const e of edges) {
    if (!allowed.has(e.line)) continue;
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from).push({ to: e.to, line: e.line, minutes: e.minutes, km: e.km });
    adj.get(e.to).push({ to: e.from, line: e.line, minutes: e.minutes, km: e.km });
  }
  const dist = new Map([[fromId, 0]]);
  const prev = new Map();
  const queue = [[0, fromId]];
  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, u] = queue.shift();
    if (u === toId) break;
    if (d > dist.get(u)) continue;
    for (const e of adj.get(u) || []) {
      const nd = d + e.km;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, { from: u, line: e.line, minutes: e.minutes, km: e.km });
        queue.push([nd, e.to]);
      }
    }
  }
  const steps = [];
  let cur = toId;
  while (cur !== fromId) {
    const p = prev.get(cur);
    assert(p, `Path not found for ${fromId} -> ${toId} on [${[...allowed].join(",")}]`);
    steps.unshift({ from: p.from, to: cur, line: p.line, minutes: p.minutes, km: p.km });
    cur = p.from;
  }
  return steps;
}

function verifyOperatorTableBoundaries(api) {
  const cases = [
    // JR東日本 (2026-03-14 幹線一本化表)
    ["JR", 3.0, "ic", 155],
    ["JR", 3.0, "ticket", 160],
    ["JR", 6.0, "ic", 199],
    ["JR", 10.0, "ic", 209],
    ["JR", 15.0, "ic", 253],
    ["JR", 16.3, "ic", 341],
    ["JR", 16.3, "ticket", 350],
    ["JR", 27.4, "ic", 528],
    ["JR", 27.4, "ticket", 530],
    ["JR", 35.0, "ic", 616],
    ["JR", 35.3, "ic", 715],
    ["JR", 35.3, "ticket", 720],
    ["JR", 100.0, "ic", 1782],
    ["JR", 100.0, "ticket", 1790],
    ["JR", 105.0, "ic", 2090],
    ["JR", 220.0, "ticket", 3850],
    ["JR", 1200.0, "ticket", 14520],
    // つくばエクスプレス (MIR, 2026-03-14)
    ["MIR", 3.0, "ic", 180],
    ["MIR", 7.0, "ic", 271],
    ["MIR", 7.0, "ticket", 280],
    ["MIR", 7.6, "ic", 320],
    ["MIR", 58.3, "ic", 1280],
    // 西武鉄道 (SEIBU, 2026-03-14)
    ["SEIBU", 4.0, "ic", 169],
    ["SEIBU", 4.0, "ticket", 170],
    ["SEIBU", 24.6, "ic", 402],
    ["SEIBU", 24.6, "ticket", 410],
    ["SEIBU", 80.0, "ic", 800],
    // JR北海道 (JR_HOKKAIDO, 2025-04-01)
    ["JR_HOKKAIDO", 3.0, "ic", 210],
    ["JR_HOKKAIDO", 33.7, "ic", 800],
    ["JR_HOKKAIDO", 136.8, "ic", 3080],
    ["JR_HOKKAIDO", 480.0, "ticket", 8800],
    ["JR_HOKKAIDO", 520.0, "ticket", 9460],
    // JR九州 (JR_KYUSHU, 2025-04-01)
    ["JR_KYUSHU", 3.0, "ic", 200],
    ["JR_KYUSHU", 35.7, "ic", 870],
    ["JR_KYUSHU", 80.0, "ticket", 1730],
    ["JR_KYUSHU", 100.0, "ticket", 2130],
    ["JR_KYUSHU", 200.0, "ticket", 4180],
    ["JR_KYUSHU", 400.0, "ticket", 7700],
    // JR四国 (2023-04-01) / JR東海 / JR西日本
    ["JR_SHIKOKU", 3.0, "ic", 190],
    ["JR_SHIKOKU", 10.0, "ic", 280],
    ["JR_WEST", 3.0, "ic", 150],
    ["JR_CENTRAL", 6.0, "ic", 190],
    // 関東大手・準大手私鉄 (2023〜2026改定・バリアフリー料金込)
    ["KEIO", 8.0, "ic", 188],
    ["TOKYU", 5.0, "ic", 180],
    ["KEIKYU", 3.0, "ic", 150],
    ["KEIKYU", 8.0, "ic", 228],
    ["TOBU", 3.0, "ic", 157],
    ["ODAKYU", 3.0, "ic", 136],
    ["KEISEI", 3.0, "ic", 146],
    ["SOTETSU", 3.0, "ic", 157],
    ["HOKUSO", 3.0, "ic", 188],
    ["TOYO_RAPID", 5.0, "ic", 293],
    ["TOKYO_MONORAIL", 17.0, "ic", 519],
    ["SHONAN_MONORAIL", 2.0, "ic", 220],
    // 全国主要私鉄・公営 (2023〜2026改定)
    ["KEIHAN", 3.0, "ic", 180],
    ["NISHITETSU", 3.0, "ic", 180],
    ["MEITETSU", 3.0, "ic", 180],
    ["KINTETSU", 3.0, "ic", 180],
    ["NANKAI", 3.0, "ic", 180],
    ["HANKYU", 4.0, "ic", 170],
    ["HANSHIN", 4.0, "ic", 160],
    ["OSAKA_METRO", 3.0, "ic", 190],
    ["HIROSHIMA_TRAM", 10.0, "ic", 240]
  ];

  for (const [opId, km, fareType, expected] of cases) {
    const actual = api.calculateOperatorFare(opId, km, { useToeiFreePass: false, fareType });
    assert.strictEqual(
      actual,
      expected,
      `${opId} (${km}km, ${fareType}): expected ¥${expected}, got ¥${actual}`
    );
  }
  assert.strictEqual(
    api.calculateOperatorFare("JR", 8.0, { useToeiFreePass: false, fareType: "ic" }, "JR_HACHIKO"),
    220,
    "JR_EAST_LOCAL (JR_HACHIKO 8km) must be 220"
  );

  // JR西日本 京阪神拡大電車特定区間 (2025-04-01 鉄道駅BF+10円込) 16〜400km
  const jrwUrbanCases = [
    [20.0, 330], [25.0, 420], [30.0, 500], [35.0, 590],
    [40.0, 670], [45.0, 760], [50.0, 850], [60.0, 970],
    [100.0, 1650], [200.0, 3210], [400.0, 6290]
  ];
  for (const [km, expected] of jrwUrbanCases) {
    const actual = api.calculateOperatorFare("JR_WEST", km, { useToeiFreePass: false, fareType: "ic" }, "JR_WEST_TOUKAIDOUSEN", "urban");
    assert.strictEqual(actual, expected, `JR_WEST urban (${km}km): expected ¥${expected}, got ¥${actual}`);
  }

  // 京成松戸線 (2023-10-01 別運賃表)
  const matsudCases = [
    [5.0, "ic", 167], [5.0, "ticket", 170],
    [9.0, "ic", 188], [9.0, "ticket", 190],
    [13.0, "ic", 209], [13.0, "ticket", 210],
    [17.0, "ic", 230], [17.0, "ticket", 230],
    [22.0, "ic", 252], [22.0, "ticket", 260],
    [27.0, "ic", 272], [27.0, "ticket", 280]
  ];
  for (const [km, fareType, expected] of matsudCases) {
    const actual = api.calculateOperatorFare("KEISEI", km, { useToeiFreePass: false, fareType }, "KEISEI_MATSUDO");
    assert.strictEqual(actual, expected, `KEISEI_MATSUDO (${km}km, ${fareType}): expected ¥${expected}, got ¥${actual}`);
  }

  // 箱根登山ケーブルカー (分離運賃表)
  const cableCases = [
    [0.2, 90], [0.5, 170], [0.8, 250], [1.0, 340], [1.2, 430]
  ];
  for (const [km, expected] of cableCases) {
    const actual = api.calculateOperatorFare("HAKONE_TOZAN", km, { useToeiFreePass: false, fareType: "ic" }, "HAKONE_CABLE");
    assert.strictEqual(actual, expected, `HAKONE_CABLE (${km}km): expected ¥${expected}, got ¥${actual}`);
  }

  console.log(`✅ 主要事業者 運賃テーブル境界値検証 PASS (${cases.length + 1 + jrwUrbanCases.length + matsudCases.length + cableCases.length}件)`);
}

function verifyMusashiKoganeiToKitaSenjuFiveRoutes(data, api) {
  const { edges } = data;
  const evalRoute = (steps, opts) => api.evaluatePath(steps, opts);

  // 経路1: 武蔵小金井 ->(JR中央)-> 東中野 ->(大江戸)-> 上野御徒町 ->(徒歩)-> 仲御徒町 ->(日比谷)-> 北千住
  const path1 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "higashi_nakano", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "higashi_nakano", "ueno_okachimachi", ["TOEI_OEDO"]),
    ...findLineRestrictedPath(edges, "ueno_okachimachi", "naka_okachimachi", ["TRANSFER_WALK_LINE"]),
    ...findLineRestrictedPath(edges, "naka_okachimachi", "kita_senju", ["METRO_HIBIYA"])
  ];
  const r1Ic = evalRoute(path1, { useToeiFreePass: true, fareType: "ic" });
  const r1Ticket = evalRoute(path1, { useToeiFreePass: true, fareType: "ticket" });
  assert.strictEqual(r1Ic.totalFare, 519, `Route1 IC expected 519, got ${r1Ic.totalFare}`);
  assert.strictEqual(r1Ticket.totalFare, 530, `Route1 Ticket expected 530, got ${r1Ticket.totalFare}`);

  // 経路2: 武蔵小金井 ->(JR中央)-> 御茶ノ水 ->(JR総武)-> 秋葉原 ->(TX)-> 北千住
  const path2 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "ochanomizu", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "ochanomizu", "akihabara", ["JR_SOBU"]),
    ...findLineRestrictedPath(edges, "akihabara", "kita_senju", ["MIR_TX"])
  ];
  const r2Ic = evalRoute(path2, { useToeiFreePass: true, fareType: "ic" });
  const r2Ticket = evalRoute(path2, { useToeiFreePass: true, fareType: "ticket" });
  assert.strictEqual(r2Ic.totalFare, 848, `Route2 IC expected 848, got ${r2Ic.totalFare}`);
  assert.strictEqual(r2Ticket.totalFare, 850, `Route2 Ticket expected 850, got ${r2Ticket.totalFare}`);

  // searchRoutesList でも TX 経路として 848円 が返ることを検証
  const searchedIc = api.searchRoutesList("musashi_koganei", "kita_senju", [], {
    useToeiFreePass: true,
    fareType: "ic",
    includeToeiBus: true,
    accessibleTransfer: true
  });
  const txSearchRoute = searchedIc.find((r) => r.segments.some((s) => s.lineId === "MIR_TX"));
  assert(txSearchRoute, "searchRoutesList(musashi_koganei -> kita_senju) must include TX route");
  assert.strictEqual(txSearchRoute.totalFare, 848, `TX search route IC expected 848, got ${txSearchRoute.totalFare}`);

  // 経路3: 武蔵小金井 ->(JR中央)-> 新宿 ->(JR山手)-> 日暮里 ->(JR常磐)-> 北千住 (JRのみ)
  // Phase 2: official-fare-overrides.json により公式営業キロ 35.3km (36〜40km帯: IC 715円 / きっぷ 720円) を達成
  const path3 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "shinjuku", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "shinjuku", "nippori", ["JR_YAMANOTE"]),
    ...findLineRestrictedPath(edges, "nippori", "kita_senju", ["JR_JOBAN"])
  ];
  const r3Ic = evalRoute(path3, { useToeiFreePass: false, fareType: "ic" });
  const r3Ticket = evalRoute(path3, { useToeiFreePass: false, fareType: "ticket" });
  assert.strictEqual(r3Ic.totalKm, 35.3, `Route3 totalKm expected 35.3, got ${r3Ic.totalKm}`);
  assert.strictEqual(r3Ic.totalFare, 715, `Route3 IC expected 715 (35.3km official), got ${r3Ic.totalFare}`);
  assert.strictEqual(r3Ticket.totalFare, 720, `Route3 Ticket expected 720 (35.3km official), got ${r3Ticket.totalFare}`);

  // 経路4: 武蔵小金井 ->(JR中央)-> 荻窪 ->(丸ノ内線)-> 国会議事堂前 ->(千代田線)-> 北千住
  const path4 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "ogikubo", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "ogikubo", "kokkai_gijidomae", ["METRO_MARUNOUCHI"]),
    ...findLineRestrictedPath(edges, "kokkai_gijidomae", "kita_senju", ["METRO_CHIYODA"])
  ];
  const r4Ic = evalRoute(path4, { useToeiFreePass: false, fareType: "ic" });
  assert.strictEqual(r4Ic.segments[0].fare, 253, `Route4 JR leg IC expected 253, got ${r4Ic.segments[0].fare}`);
  assert.strictEqual(r4Ic.totalFare, 546, `Route4 IC total expected 546, got ${r4Ic.totalFare}`);

  // 経路5: 武蔵小金井 ->(JR中央)-> 中野 ->(東西線)-> 大手町 ->(千代田線)-> 北千住
  const path5 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "nakano", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "nakano", "otemachi", ["METRO_TOZAI"]),
    ...findLineRestrictedPath(edges, "otemachi", "kita_senju", ["METRO_CHIYODA"])
  ];
  const r5Ic = evalRoute(path5, { useToeiFreePass: false, fareType: "ic" });
  const r5Ticket = evalRoute(path5, { useToeiFreePass: false, fareType: "ticket" });
  assert.strictEqual(r5Ic.segments[0].fare, 253, `Route5 JR leg IC expected 253, got ${r5Ic.segments[0].fare}`);
  assert.strictEqual(r5Ic.totalFare, 546, `Route5 IC total expected 546, got ${r5Ic.totalFare}`);
  assert.strictEqual(r5Ticket.totalFare, 560, `Route5 Ticket total expected 560, got ${r5Ticket.totalFare}`);

  console.log("✅ 武蔵小金井 → 北千住 5経路 運賃検証 PASS");
}

function verifyReferenceRoutes(data, api) {
  const { edges } = data;
  const referenceCases = [
    {
      name: "JR東日本 東京→品川 (東海道線)",
      fromId: "tokyo",
      toId: "shinagawa",
      lineIds: ["JR_TOKAIDO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 209
    },
    {
      name: "JR東日本 新宿→八王子 (中央線 2026-03-14特定運賃)",
      fromId: "shinjuku",
      toId: "hachioji",
      lineIds: ["JR_CHUO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 616
    },
    {
      name: "TX 秋葉原→北千住",
      fromId: "akihabara",
      toId: "kita_senju",
      lineIds: ["MIR_TX"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 320
    },
    {
      name: "TX 秋葉原→つくば",
      fromId: "akihabara",
      toId: "tsukuba",
      lineIds: ["MIR_TX"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 1280
    },
    {
      name: "西武 池袋→所沢 (IC)",
      fromId: "ikebukuro",
      toId: "tokorozawa",
      lineIds: ["SEIBU_IKEBUKURO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 402
    },
    {
      name: "西武 池袋→所沢 (きっぷ)",
      fromId: "ikebukuro",
      toId: "tokorozawa",
      lineIds: ["SEIBU_IKEBUKURO"],
      fareType: "ticket",
      useToeiFreePass: false,
      expectedFare: 410
    },
    {
      name: "JR北海道 札幌→小樽 (函館本線)",
      fromId: "sapporo_2",
      toId: "otaru",
      lineIds: ["JR_HOKKAIDO_HAKODATESEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 800
    },
    {
      name: "JR北海道 札幌→旭川 (函館本線)",
      fromId: "sapporo_2",
      toId: "asahikawa",
      lineIds: ["JR_HOKKAIDO_HAKODATESEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 3080
    },
    {
      name: "JR九州 博多→久留米 (鹿児島本線)",
      fromId: "hakata",
      toId: "kurume",
      lineIds: ["JR_KYUSHU_KAGOSHIMASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 870
    },
    {
      name: "JR九州 博多→小倉 (鹿児島本線)",
      fromId: "hakata",
      toId: "kokura",
      lineIds: ["JR_KYUSHU_KAGOSHIMASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 1510
    },
    {
      name: "都営大江戸線 東中野→上野御徒町 (パスOFF)",
      fromId: "higashi_nakano",
      toId: "ueno_okachimachi",
      lineIds: ["TOEI_OEDO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 272
    },
    {
      name: "東京メトロ日比谷線 仲御徒町→北千住",
      fromId: "naka_okachimachi",
      toId: "kita_senju",
      lineIds: ["METRO_HIBIYA"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 178
    },
    {
      name: "東京メトロ千代田線 綾瀬→北千住 (2026-03-14特定運賃 IC)",
      fromId: "ayase",
      toId: "kita_senju",
      lineIds: ["METRO_CHIYODA"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 155
    },
    {
      name: "東京メトロ千代田線 綾瀬→北千住 (2026-03-14特定運賃 きっぷ)",
      fromId: "ayase",
      toId: "kita_senju",
      lineIds: ["METRO_CHIYODA"],
      fareType: "ticket",
      useToeiFreePass: false,
      expectedFare: 160
    },
    {
      name: "京急 品川→羽田空港第1・第2 (+50円加算)",
      fromId: "shinagawa",
      toId: "haneda_airport",
      lineIds: ["KEIKYU_MAIN", "KEIKYU_AIRPORT"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 327
    },
    {
      name: "京急 天空橋→羽田空港第1・第2 (加算対象外)",
      fromId: "tenk_bashi",
      toId: "haneda_airport",
      lineIds: ["KEIKYU_AIRPORT"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 180
    },
    {
      name: "Osaka Metro コスモスクエア→夢洲 (+90円加算)",
      fromId: "cosmosquare",
      toId: "yumeshima",
      lineIds: ["OSAKA_METRO_4GOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 330
    },
    {
      name: "南海 泉佐野→関西空港 (+230円加算)",
      fromId: "izumisano",
      toId: "kansai_airport",
      lineIds: ["NANKAI_KUUKOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 520
    },
    {
      name: "JR北海道 南千歳→新千歳空港 (+20円加算)",
      fromId: "minami_chitose",
      toId: "new_chitose_airport",
      lineIds: ["JR_HOKKAIDO_CHITOSESEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 230
    },
    {
      name: "JR西日本 大阪→三ノ宮 (東海道線・京阪神拡大電車特定区間 BF込)",
      fromId: "osaka",
      toId: "sannomiya_2",
      lineIds: ["JR_WEST_TOUKAIDOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 590
    },
    {
      name: "JR西日本 大阪→京都 (東海道線・京阪神拡大電車特定区間 BF込)",
      fromId: "osaka",
      toId: "kyoto",
      lineIds: ["JR_WEST_TOUKAIDOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 760
    },
    {
      name: "京成松戸線 松戸→新鎌ヶ谷 (2023-10-01別表 IC)",
      fromId: "matsudo",
      toId: "shin_kamagaya",
      lineIds: ["KEISEI_MATSUDO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 209
    },
    {
      name: "京成松戸線 松戸→京成津田沼 (2023-10-01別表 IC)",
      fromId: "matsudo",
      toId: "keisei_tsudanuma",
      lineIds: ["KEISEI_MATSUDO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 272
    },
    {
      name: "京成松戸線 松戸→京成津田沼 (2023-10-01別表 きっぷ)",
      fromId: "matsudo",
      toId: "keisei_tsudanuma",
      lineIds: ["KEISEI_MATSUDO"],
      fareType: "ticket",
      useToeiFreePass: false,
      expectedFare: 280
    },
    {
      name: "京成松戸線＋本線 松戸→京成津田沼→京成船橋 (別運賃併算)",
      fromId: "matsudo",
      toId: "keisei_funabashi",
      lineIds: ["KEISEI_MATSUDO", "KEISEI_MAIN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 439
    },
    {
      name: "箱根登山ケーブルカー 強羅→早雲山",
      fromId: "g_ra",
      toId: "s_unzan",
      lineIds: ["HAKONE_CABLE"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 430
    },
    {
      name: "箱根登山鉄道＋ケーブルカー 小田原→強羅→早雲山 (別運賃併算)",
      fromId: "odawara",
      toId: "s_unzan",
      lineIds: ["HAKONE_TOZAN_RAIL", "HAKONE_CABLE"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 1200
    },
    {
      name: "京成本線 京成成田→空港第2ビル (特定加算運賃 IC)",
      fromId: "keisei_narita",
      toId: "narita_airport_terminal_2_3",
      lineIds: ["KEISEI_MAIN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 272
    },
    {
      name: "京成本線 京成成田→空港第2ビル (特定加算運賃 きっぷ)",
      fromId: "keisei_narita",
      toId: "narita_airport_terminal_2_3",
      lineIds: ["KEISEI_MAIN"],
      fareType: "ticket",
      useToeiFreePass: false,
      expectedFare: 280
    },
    {
      name: "京成本線 京成上野→成田空港 (+140円加算 IC)",
      fromId: "keisei_ueno",
      toId: "narita_airport_terminal_1",
      lineIds: ["KEISEI_MAIN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 1052
    },
    {
      name: "京成本線 京成上野→成田空港 (+140円加算 きっぷ)",
      fromId: "keisei_ueno",
      toId: "narita_airport_terminal_1",
      lineIds: ["KEISEI_MAIN"],
      fareType: "ticket",
      useToeiFreePass: false,
      expectedFare: 1060
    },
    {
      name: "京阪 淀屋橋→出町柳 (鴨東線+60円加算)",
      fromId: "yodoyabashi",
      toId: "demachiyanagi",
      lineIds: ["KEIHAN_KEIHANHONSEN", "KEIHAN_OUTOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 550
    },
    {
      name: "京阪 京橋→中之島 (中之島線+60円加算)",
      fromId: "kyobashi_2",
      toId: "nakanoshima_3",
      lineIds: ["KEIHAN_KEIHANHONSEN", "KEIHAN_NAKANOSHIMASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 300
    },
    {
      name: "近鉄けいはんな線 長田→荒本 (+40円加算)",
      fromId: "nagata_2",
      toId: "aramoto",
      lineIds: ["KINTETSU_KEIHANNASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 220
    },
    {
      name: "近鉄けいはんな線 荒本→学研奈良登美ヶ丘 (+110円加算)",
      fromId: "aramoto",
      toId: "gakken_nara_tomigaoka",
      lineIds: ["KINTETSU_KEIHANNASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 540
    },
    {
      name: "近鉄けいはんな線 長田→学研奈良登美ヶ丘 (+130円加算)",
      fromId: "nagata_2",
      toId: "gakken_nara_tomigaoka",
      lineIds: ["KINTETSU_KEIHANNASEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 620
    },
    {
      name: "南海空港線 りんくうタウン→関西空港 (特定運賃370円)",
      fromId: "rinku_town",
      toId: "kansai_airport",
      lineIds: ["NANKAI_KUUKOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 370
    },
    {
      name: "南海 難波→関西空港 (+230円加算)",
      fromId: "namba_2",
      toId: "kansai_airport",
      lineIds: ["NANKAI_NANKAIHONSEN", "NANKAI_KUUKOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 970
    },
    {
      name: "JR東海 名古屋→金山 (特定+名古屋BF+10円)",
      fromId: "nagoya",
      toId: "kanayama",
      lineIds: ["JR_CENTRAL_TOUKAIDOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 180
    },
    {
      name: "JR東海 名古屋→岐阜 (特定+名古屋BF+10円)",
      fromId: "nagoya",
      toId: "gifu",
      lineIds: ["JR_CENTRAL_TOUKAIDOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 480
    },
    {
      name: "JR東海 名古屋→多治見 (名古屋BF+10円)",
      fromId: "nagoya",
      toId: "tajimi",
      lineIds: ["JR_CENTRAL_CHUUOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 690
    },
    {
      name: "JR東海 大府→武豊 (名古屋BF+10円)",
      fromId: "obu",
      toId: "taketoyo",
      lineIds: ["JR_CENTRAL_TAKETOYOSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 340
    },
    {
      name: "JR東海 静岡→浜松 (名古屋BF対象外)",
      fromId: "shizuoka",
      toId: "hamamatsu",
      lineIds: ["JR_CENTRAL_TOUKAIDOUSEN"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 1340
    }
  ];

  for (const tc of referenceCases) {
    const steps = findLineRestrictedPath(edges, tc.fromId, tc.toId, tc.lineIds);
    const route = api.evaluatePath(steps, {
      useToeiFreePass: tc.useToeiFreePass,
      fareType: tc.fareType
    });
    assert.strictEqual(
      route.totalFare,
      tc.expectedFare,
      `${tc.name}: expected ¥${tc.expectedFare}, got ¥${route.totalFare} (${route.totalKm}km)`
    );
  }
  // 京阪 鴨東線＋中之島線通し乗車で加算上限60円（重複加算なし）を検証
  const keihanThroughSteps = [
    ...findLineRestrictedPath(edges, "demachiyanagi", "sanjo", ["KEIHAN_OUTOUSEN"]),
    ...findLineRestrictedPath(edges, "sanjo", "temmabashi", ["KEIHAN_KEIHANHONSEN"]),
    ...findLineRestrictedPath(edges, "temmabashi", "nakanoshima_3", ["KEIHAN_NAKANOSHIMASEN"])
  ];
  const keihanThroughRoute = api.evaluatePath(keihanThroughSteps, { useToeiFreePass: false, fareType: "ic" });
  assert.strictEqual(keihanThroughRoute.totalFare, 560, `KEIHAN 出町柳->中之島 expected 560 (53km 500 + max 60), got ${keihanThroughRoute.totalFare}`);

  // searchRoutes でも addOnTable / bfZoneAddOn / specialFare が一致することを検証
  const keihannaSearch = api.searchRoutes("nagata_2", "gakken_nara_tomigaoka", { useToeiFreePass: false, fareType: "ic" });
  assert(keihannaSearch.some((r) => r.totalFare === 620), "searchRoutes(長田->学研奈良登美ヶ丘) must include 620");
  const jrcSearch = api.searchRoutes("nagoya", "tajimi", { useToeiFreePass: false, fareType: "ic" });
  assert(jrcSearch.some((r) => r.totalFare === 690), "searchRoutes(名古屋->多治見) must include 690 (with Nagoya BF+10)");

  console.log(`✅ 主要基準区間 運賃検証 PASS (${referenceCases.length + 3}区間)`);
}

function verifyFareAccuracyAndMetadata(data, api) {
  assert.strictEqual(data.operators.JR_SHIKOKU.fareUpdatedAt, "2023-05-20", "JR_SHIKOKU fareUpdatedAt must be 2023-05-20");
  assert.strictEqual(data.operators.JR_CENTRAL.fareUpdatedAt, "2024-04-01", "JR_CENTRAL fareUpdatedAt must be 2024-04-01");
  assert.strictEqual(data.lines.KEISEI_MATSUDO.separateFareGroup, true, "KEISEI_MATSUDO must have separateFareGroup=true");
  assert.strictEqual(data.lines.HAKONE_CABLE.separateFareGroup, true, "HAKONE_CABLE must have separateFareGroup=true");
  assert.strictEqual(data.lines.HAKONE_CABLE.fareAccuracy, "estimated", "HAKONE_CABLE must carry fareAccuracy=estimated");
  assert.strictEqual(data.lines.NANKAI_SEMBOKUSEN.fareAccuracy, "estimated", "NANKAI_SEMBOKUSEN must carry fareAccuracy=estimated");

  const expectedExactOps = [
    "TOEI", "TOEI_BUS", "METRO", "JR", "SEIBU", "TOBU", "TOKYU", "ODAKYU", "KEIKYU",
    "KEISEI", "MIR", "YURIKAMOME", "TWR", "HOKUSO", "TOYO_RAPID", "SAITAMA_RAILWAY",
    "MINATOMIRAI", "YOKOHAMA_SUBWAY", "ENODEN", "SHONAN_MONORAIL", "TOKYO_MONORAIL",
    "CHIBA_MONORAIL", "SHIBAYAMA", "RYUTETSU", "DISNEY_RESORT", "YAMAMAN",
    "OSAKA_METRO", "KYOTO_SUBWAY", "NAGOYA_SUBWAY", "FUKUOKA_SUBWAY", "SAPPORO_SUBWAY",
    "SENDAI_SUBWAY", "NANKAI", "NISHITETSU", "HIROSHIMA_TRAM"
  ];
  const expectedEstimatedOps = [
    "KEIO", "SOTETSU", "HAKONE_TOZAN",
    "NEW_SHUTTLE", "SEASIDE_LINE", "KEIO_BUS", "TAMA_MONORAIL", "KOBE_SUBWAY",
    "KINTETSU", "HANKYU", "HANSHIN", "MEITETSU", "KEIHAN",
    "JR_CENTRAL", "JR_WEST", "JR_HOKKAIDO", "JR_KYUSHU", "JR_SHIKOKU"
  ];
  for (const opId of expectedExactOps) {
    assert.strictEqual(data.operators[opId].fareAccuracy, "exact", `${opId} must have fareAccuracy=exact`);
  }
  for (const opId of expectedEstimatedOps) {
    assert.strictEqual(data.operators[opId].fareAccuracy, "estimated", `${opId} must have fareAccuracy=estimated`);
  }

  // 路線単位判定 & JR東日本 幹線・地方交通線またがり判定
  const { edges } = data;
  const omeSteps = findLineRestrictedPath(edges, "tachikawa", "haijima", ["JR_OME"]);
  const hachikoSteps = findLineRestrictedPath(edges, "haijima", "komagawa", ["JR_HACHIKO"]);
  const omeRoute = api.evaluatePath(omeSteps, { useToeiFreePass: false, fareType: "ic" });
  const hachikoRoute = api.evaluatePath(hachikoSteps, { useToeiFreePass: false, fareType: "ic" });
  const straddleRoute = api.evaluatePath([...omeSteps, ...hachikoSteps], { useToeiFreePass: false, fareType: "ic" });
  assert.strictEqual(omeRoute.segments[0].fareAccuracy, "exact", "JR_OME alone must be exact");
  assert.strictEqual(hachikoRoute.segments[0].fareAccuracy, "exact", "JR_HACHIKO alone must be exact");
  assert(
    straddleRoute.segments.every((s) => s.fareAccuracy === "estimated"),
    "JR trunk + local straddle must downgrade segment fareAccuracy to estimated"
  );

  const jrwRoute = api.evaluatePath(
    findLineRestrictedPath(edges, "osaka", "sannomiya_2", ["JR_WEST_TOUKAIDOUSEN"]),
    { useToeiFreePass: false, fareType: "ic" }
  );
  assert.strictEqual(jrwRoute.segments[0].fareAccuracy, "estimated", "JR_WEST segment must carry fareAccuracy=estimated");

  const matsudRoute = api.evaluatePath(
    findLineRestrictedPath(edges, "matsudo", "keisei_tsudanuma", ["KEISEI_MATSUDO"]),
    { useToeiFreePass: false, fareType: "ic" }
  );
  assert.strictEqual(matsudRoute.segments[0].fareAccuracy, "exact", "KEISEI_MATSUDO segment must be exact");

  console.log(`✅ fareAccuracy厳格化・改定日メタ・路線単位判定検証 PASS (${expectedExactOps.length} exact / ${expectedEstimatedOps.length} estimated)`);
}

function logPhase3Handoff() {
  console.log("ℹ️ 次ホップ引き継ぎ対象: Hop 5 Android同期(ToeiPassNavi)・Hop 6 QA/監査");
}

function main() {
  const { data, api } = loadTransitRouter();
  verifyOperatorTableBoundaries(api);
  verifyMusashiKoganeiToKitaSenjuFiveRoutes(data, api);
  verifyReferenceRoutes(data, api);
  verifyFareAccuracyAndMetadata(data, api);
  logPhase3Handoff();
  console.log("🎉 verify-fares.js 全スイート PASS");
}

main();
