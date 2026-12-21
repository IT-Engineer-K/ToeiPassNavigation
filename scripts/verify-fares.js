/**
 * 主要事業者運賃表 & ゴールデンルート運賃検証スクリプト (verify-fares.js)
 *
 * 使い方:
 *   node scripts/verify-fares.js
 *
 * Phase 1B 時点の検証対象:
 *   1. 更新済み主要5社 (JR東日本 / つくばエクスプレス / 西武鉄道 / JR北海道 / JR九州) の運賃テーブル境界値
 *   2. 武蔵小金井 → 北千住 5経路（IC / きっぷ）
 *   3. 主要5社・都営・東京メトロの基準区間実路線経路
 *   ※未確認の特例・加算運賃・営業キロ辞書は KNOWN_PHASE2_GAPS として記録し、Phase 2 (Hop 3〜4) で拡充する。
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT_DIR = path.join(__dirname, "..");

function loadTransitRouter() {
  const transitPath = path.join(ROOT_DIR, "transit-data.json");
  const routerPath = path.join(ROOT_DIR, "router.js");
  const data = JSON.parse(fs.readFileSync(transitPath, "utf-8"));
  const routerCode = fs.readFileSync(routerPath, "utf-8");

  const sandbox = { console, Map, Set, Uint8Array, Array, Object, Math, Infinity };
  vm.createContext(sandbox);
  vm.runInContext(
    `const OPERATORS = ${JSON.stringify(data.operators)};\n` +
      `const LINES = ${JSON.stringify(data.lines)};\n` +
      `const STATIONS = ${JSON.stringify(data.stations)};\n` +
      `const EDGES = ${JSON.stringify(data.edges)};\n` +
      `${routerCode}\n` +
      `this.__API = { searchRoutes, evaluatePath, calculateOperatorFare };`,
    sandbox
  );

  return { data, api: sandbox.__API };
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
    ["JR_KYUSHU", 400.0, "ticket", 7700]
  ];

  for (const [opId, km, fareType, expected] of cases) {
    const actual = api.calculateOperatorFare(opId, km, { useToeiFreePass: false, fareType });
    assert.strictEqual(
      actual,
      expected,
      `${opId} (${km}km, ${fareType}): expected ¥${expected}, got ¥${actual}`
    );
  }
  console.log(`✅ 主要5社 運賃テーブル境界値検証 PASS (${cases.length}件)`);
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

  // searchRoutes でも [早] 経路として 848円 / 850円 が返ることを検証
  const searchedIc = api.searchRoutes("musashi_koganei", "kita_senju", {
    useToeiFreePass: true,
    fareType: "ic",
    includeToeiBus: true,
    accessibleTransfer: true
  });
  const txSearchRoute = searchedIc.find((r) => r.segments.some((s) => s.lineId === "MIR_TX"));
  assert(txSearchRoute, "searchRoutes(musashi_koganei -> kita_senju) must include TX route");
  assert.strictEqual(txSearchRoute.totalFare, 848, `TX search route IC expected 848, got ${txSearchRoute.totalFare}`);

  // 経路3: 武蔵小金井 ->(JR中央)-> 新宿 ->(JR山手)-> 日暮里 ->(JR常磐)-> 北千住 (JRのみ)
  // Phase 1B時点: 2026-03-14幹線表適用で 旧418/420 -> 616/620 (N02距離35.0km)。公式35.3km (715/720) 補正はPhase 2で実施。
  const path3 = [
    ...findLineRestrictedPath(edges, "musashi_koganei", "shinjuku", ["JR_CHUO"]),
    ...findLineRestrictedPath(edges, "shinjuku", "nippori", ["JR_YAMANOTE"]),
    ...findLineRestrictedPath(edges, "nippori", "kita_senju", ["JR_JOBAN"])
  ];
  const r3Ic = evalRoute(path3, { useToeiFreePass: false, fareType: "ic" });
  const r3Ticket = evalRoute(path3, { useToeiFreePass: false, fareType: "ticket" });
  assert.strictEqual(r3Ic.totalFare, 616, `Route3 IC expected 616 (35.0km Hop2 baseline), got ${r3Ic.totalFare}`);
  assert.strictEqual(r3Ticket.totalFare, 620, `Route3 Ticket expected 620 (35.0km Hop2 baseline), got ${r3Ticket.totalFare}`);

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
      name: "JR東日本 新宿→八王子 (中央線)",
      fromId: "shinjuku",
      toId: "hachioji",
      lineIds: ["JR_CHUO"],
      fareType: "ic",
      useToeiFreePass: false,
      expectedFare: 715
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
  console.log(`✅ 主要基準区間 運賃検証 PASS (${referenceCases.length}区間)`);
}

function logPhase2TodoGaps() {
  const pendingHop3Items = [
    "JR東日本: 地方交通線区分・大都市近郊区間最短営業キロ特例・営業キロ補正辞書 (例: 武蔵小金井->北千住 JR経路 35.0km vs 公式 35.3km で 616->715円)",
    "JR北海道/JR九州: 地方交通線・長距離帯 (521km+/401km+)・南千歳〜新千歳空港加算(20円)等の特例調査",
    "JR西日本(2025-04-01改定)・JR東海・JR四国・関東14社・全国主要私鉄の2026年最新表＆鉄道駅バリアフリー料金統合確認",
    "加算運賃(京急羽田空港・京成成田スカイアクセス・北総・東葉高速等)・特定運賃(東京メトロ綾瀬〜北千住等)・fareAccuracy厳格化"
  ];
  console.log("ℹ️ 次回調査対象 (Hop 3 / Phase 2A 引き継ぎ項目):");
  for (const item of pendingHop3Items) {
    console.log(`   - ${item}`);
  }
}

function main() {
  const { data, api } = loadTransitRouter();
  verifyOperatorTableBoundaries(api);
  verifyMusashiKoganeiToKitaSenjuFiveRoutes(data, api);
  verifyReferenceRoutes(data, api);
  logPhase2TodoGaps();
  console.log("🎉 verify-fares.js 全スイート PASS");
}

main();
