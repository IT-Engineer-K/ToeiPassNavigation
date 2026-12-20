/**
 * 首都圏全駅統合ビルドスクリプト (build-kanto-data.js)
 *
 * 使い方:
 *   node scripts/build-kanto-data.js [--n02-dir <path>]
 *
 * 統合優先順位:
 *   1. data.js の既存200駅ID・都営6線・都営/京王バス・i18n-dict.json 5言語辞書を優先保持
 *   2. ODPT API 6事業者（Toei, TokyoMetro, Yurikamome, TWR, MIR, TamaMonorail）で駅順・5言語補完
 *      ※ トークンは環境変数 ODPT_ACCESS_TOKEN または %USERPROFILE%\.secrets\odpt.env から読込（非出力）
 *   3. 国土数値情報 鉄道データ N02（CC BY 4.0）から首都圏全駅・路線トポロジー・km・乗換連絡を生成
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");
const { KANTO_OPERATORS } = require("./kanto-operators");
const { AREA_I18N, kanaToHepburn, buildStationI18n } = require("./kanto-i18n-helper");

const ROOT_DIR = path.join(__dirname, "..");
const CACHE_DIR = path.join(ROOT_DIR, ".cache");
const N02_ZIP_URL = "https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-25/N02-25_GML.zip";
const ODPT_6_OPS = ["Toei", "TokyoMetro", "Yurikamome", "TWR", "MIR", "TamaMonorail"];
const SUPPORTED_LOCALES = ["ja", "en", "zh-Hans", "zh-Hant", "ko"];

const BBOX = { minLat: 34.98, maxLat: 36.60, minLng: 138.90, maxLng: 140.90 };
const EXCLUDED_JR_LINES = new Set([
  "上越線", "吾妻線", "信越線", "両毛線", "水郡線",
  "烏山線", "日光線", "鹿島線", "久留里線", "水戸線", "東金線"
]);

// N02 が同一駅を別グループコードに分けている主要ターミナルの統合マップ
const GROUP_MERGE_MAP = {
  "003379": "003390", // 池袋 (副都心線 -> 池袋統合)
  "004301": "004297", // 武蔵小杉 (横須賀線 -> 武蔵小杉統合)
  "003785": "003766"  // 東京 (京葉線 -> 東京統合)
};

// 同名異駅のうち既存 data.js ID と衝突するものを明示解決
const LEGACY_GROUP_PIN = {
  ogawamachi: "003659", // 都営新宿線 小川町 (埼玉の東武小川町ではない)
  asakusa: "003522",    // 銀座線・浅草線・東武 浅草 (TX浅草ではない)
  sakaecho: "003253",   // 都電荒川線 栄町 (千葉モノレールではない)
  waseda: "003514",     // 都電荒川線 早稲田 (東西線早稲田は別途連絡)
  ryogoku: "003646"     // 都営大江戸線 両国 (JR両国は別途連絡)
};

const DISAMBIGUATE_NAME_BY_GROUP = {
  "003502": "浅草（TX）",
  "003570": "早稲田（東京メトロ）",
  "003654": "両国（JR）",
  "002692": "小川町（埼玉）",
  "002874": "霞ヶ関（埼玉）",
  "004593": "入谷（神奈川）",
  "003000": "平和台（流鉄）",
  "004169": "栄町（千葉）",
  "004756": "弘明寺（京急）"
};

// 明示的な地下通路・乗換連絡ペア（駅名ベース）
const EXPLICIT_TRANSFER_PAIRS = [
  ["大手町（東京駅丸の内口）", "東京"],
  ["宝町（京橋・東京駅八重洲口）", "東京"],
  ["宝町（京橋・東京駅八重洲口）", "京橋"],
  ["岩本町（秋葉原）", "秋葉原"],
  ["汐留（新橋）", "新橋"],
  ["東銀座（銀座）", "銀座"],
  ["小川町（淡路町・新御茶ノ水・御茶ノ水）", "淡路町"],
  ["小川町（淡路町・新御茶ノ水・御茶ノ水）", "新御茶ノ水"],
  ["淡路町", "新御茶ノ水"],
  ["新御茶ノ水", "御茶ノ水"],
  ["大門（浜松町）", "浜松町"],
  ["大門（浜松町）", "モノレール浜松町"],
  ["浜松町", "モノレール浜松町"],
  ["三田（田町）", "田町"],
  ["泉岳寺（高輪ゲートウェイ）", "高輪ゲートウェイ"],
  ["馬喰横山（東日本橋・馬喰町）", "東日本橋"],
  ["馬喰横山（東日本橋・馬喰町）", "馬喰町"],
  ["東日本橋", "馬喰町"],
  ["人形町（水天宮前）", "水天宮前"],
  ["春日（後楽園）", "後楽園"],
  ["日比谷（有楽町）", "有楽町"],
  ["有楽町", "銀座"],
  ["赤坂見附（永田町）", "永田町"],
  ["内幸町（霞ケ関）", "霞ヶ関"],
  ["溜池山王", "国会議事堂前"],
  ["築地市場（築地）", "築地"],
  ["築地", "新富町"],
  ["新宿", "新宿西口"],
  ["新宿", "西武新宿"],
  ["新宿西口", "西武新宿"],
  ["上野御徒町（上野・御徒町・仲御徒町）", "上野広小路"],
  ["上野御徒町（上野・御徒町・仲御徒町）", "御徒町"],
  ["上野御徒町（上野・御徒町・仲御徒町）", "仲御徒町"],
  ["上野御徒町（上野・御徒町・仲御徒町）", "京成上野"],
  ["上野", "京成上野"],
  ["上野", "上野御徒町（上野・御徒町・仲御徒町）"],
  ["大久保（新大久保）", "新大久保"],
  ["原宿（明治神宮前）", "明治神宮前"],
  ["国立競技場（千駄ケ谷）", "千駄ヶ谷"],
  ["牛込神楽坂（神楽坂）", "神楽坂"],
  ["お台場海浜公園（東京テレポート）", "東京テレポート"],
  ["青海", "東京テレポート"],
  ["大塚駅前（大塚）", "大塚"],
  ["王子駅前（王子）", "王子"],
  ["町屋駅前（町屋）", "町屋"],
  ["三ノ輪橋（三ノ輪）", "三ノ輪"],
  ["東池袋四丁目（東池袋・サンシャイン前）", "東池袋"],
  ["鬼子母神前（雑司が谷）", "雑司が谷"],
  ["新庚申塚（西巣鴨）", "西巣鴨"],
  ["浅草", "浅草（TX）"],
  ["両国", "両国（JR）"],
  ["早稲田", "早稲田（東京メトロ）"],
  ["蒲田（京急蒲田）", "京急蒲田"],
  ["新板橋（板橋）", "板橋"],
  ["戸越（戸越銀座）", "戸越銀座"],
  ["羽田空港第1・第2ターミナル", "羽田空港第1ターミナル"],
  ["羽田空港第1・第2ターミナル", "羽田空港第2ターミナル"],
  ["本八幡", "京成八幡"],
  ["船橋", "京成船橋"],
  ["千葉", "京成千葉"],
  ["弘明寺", "弘明寺（京急）"],
  ["三越前", "新日本橋"],
  ["三越前", "日本橋"]
];

// N02 で東海道線・東北線側に寄るため欠落する山手線東側・中央線・常磐線の補完区間
const SUPPLEMENTAL_RAIL_EDGES = [
  { from: "tokyo", to: "kanda", line: "JR_YAMANOTE", minutes: 2, km: 0.9 },
  { from: "kanda", to: "akihabara", line: "JR_YAMANOTE", minutes: 1, km: 0.6 },
  { from: "akihabara", to: "okachimachi", line: "JR_YAMANOTE", minutes: 1, km: 0.8 },
  { from: "okachimachi", to: "ueno", line: "JR_YAMANOTE", minutes: 1, km: 0.4 },
  { from: "ueno", to: "uguisudani", line: "JR_YAMANOTE", minutes: 1, km: 0.8 },
  { from: "uguisudani", to: "nippori", line: "JR_YAMANOTE", minutes: 1, km: 0.7 },
  { from: "nippori", to: "nishi_nippori", line: "JR_YAMANOTE", minutes: 1, km: 0.4 },
  { from: "nishi_nippori", to: "tabata", line: "JR_YAMANOTE", minutes: 1, km: 0.5 },
  { from: "shinagawa", to: "takanawa_gateway", line: "JR_YAMANOTE", minutes: 1, km: 0.6 },
  { from: "takanawa_gateway", to: "tamachi", line: "JR_YAMANOTE", minutes: 2, km: 1.2 },
  { from: "tamachi", to: "hamamatsuch", line: "JR_YAMANOTE", minutes: 2, km: 1.3 },
  { from: "hamamatsuch", to: "shimbashi", line: "JR_YAMANOTE", minutes: 2, km: 1.1 },
  { from: "shimbashi", to: "yurakucho", line: "JR_YAMANOTE", minutes: 2, km: 0.9 },
  { from: "yurakucho", to: "tokyo", line: "JR_YAMANOTE", minutes: 1, km: 0.5 },
  { from: "tokyo", to: "kanda", line: "JR_CHUO", minutes: 2, km: 0.9 },
  { from: "ueno", to: "nippori", line: "JR_JOBAN", minutes: 3, km: 1.6 }
];

function normName(s) {
  return String(s || "")
    .replace(/（.*?）/g, "")
    .replace(/\uFA10/g, "塚")
    .replace(/ケ/g, "ヶ")
    .trim();
}

function haversineKm(c1, c2) {
  const R = 6371;
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180;
  const dLon = ((c2[0] - c1[0]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function coordKey(pt) {
  return `${pt[0].toFixed(5)},${pt[1].toFixed(5)}`;
}

function readOdptToken() {
  if (process.env.ODPT_ACCESS_TOKEN && process.env.ODPT_ACCESS_TOKEN.trim()) {
    return process.env.ODPT_ACCESS_TOKEN.trim();
  }
  const secretPath = path.join(process.env.USERPROFILE || process.env.HOME || "", ".secrets", "odpt.env");
  if (secretPath && fs.existsSync(secretPath)) {
    const m = fs.readFileSync(secretPath, "utf-8").match(/^ODPT_ACCESS_TOKEN=(.+)$/m);
    if (m) return m[1].trim();
  }
  return "";
}

async function loadOdpt6Operators() {
  const cachePath = path.join(CACHE_DIR, "odpt-6ops.json");
  const token = readOdptToken();
  if (!token) {
    if (fs.existsSync(cachePath)) {
      console.log("ℹ️ ODPT_ACCESS_TOKEN 未設定のためキャッシュを使用します。");
      return JSON.parse(fs.readFileSync(cachePath, "utf-8"));
    }
    console.warn("⚠️ ODPT_ACCESS_TOKEN 未設定・キャッシュなし: N02 データのみで構築します。");
    return {};
  }

  try {
    const result = {};
    for (const op of ODPT_6_OPS) {
      const [stations, railways] = await Promise.all([
        fetch(
          `https://api.odpt.org/api/v4/odpt:Station?odpt:operator=odpt.Operator:${op}&acl:consumerKey=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(15000) }
        ).then((r) => r.json()),
        fetch(
          `https://api.odpt.org/api/v4/odpt:Railway?odpt:operator=odpt.Operator:${op}&acl:consumerKey=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(15000) }
        ).then((r) => r.json())
      ]);
      result[op] = {
        stations: Array.isArray(stations) ? stations : [],
        railways: Array.isArray(railways) ? railways : []
      };
    }
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify(result), "utf-8");
    console.log("✅ ODPT 6事業者データ取得完了");
    return result;
  } catch (err) {
    if (fs.existsSync(cachePath)) {
      console.warn(`⚠️ ODPT 取得失敗のためキャッシュを使用 (${err.code || "network"})`);
      return JSON.parse(fs.readFileSync(cachePath, "utf-8"));
    }
    throw err;
  }
}

function findN02Files(customDir) {
  const candidates = [
    customDir,
    path.join(CACHE_DIR, "n02", "N02-25_GML", "UTF-8"),
    path.join(CACHE_DIR, "n02", "UTF-8")
  ].filter(Boolean);
  for (const dir of candidates) {
    const st = path.join(dir, "N02-25_Station.geojson");
    const rs = path.join(dir, "N02-25_RailroadSection.geojson");
    if (fs.existsSync(st) && fs.existsSync(rs)) return { stPath: st, rsPath: rs };
  }
  return null;
}

async function ensureN02Files(customDir) {
  const existing = findN02Files(customDir);
  if (existing) return existing;

  const n02Dir = path.join(CACHE_DIR, "n02");
  const zipPath = path.join(n02Dir, "N02-25_GML.zip");
  fs.mkdirSync(n02Dir, { recursive: true });
  console.log("⬇️ 国土数値情報 N02-25 をダウンロード中...");
  const res = await fetch(N02_ZIP_URL, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`N02 download failed: HTTP ${res.status}`);
  fs.writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
  execFileSync("powershell", [
    "-NoProfile",
    "-Command",
    `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${n02Dir.replace(/'/g, "''")}' -Force`
  ]);
  const extracted = findN02Files(customDir);
  if (!extracted) throw new Error("N02 GeoJSON files not found after extraction");
  return extracted;
}

function classifyArea(lat, lng) {
  if (lat >= 35.53 && lat <= 35.82 && lng >= 139.56 && lng <= 139.92) return "東京23区";
  if (lat >= 35.50 && lat <= 35.85 && lng >= 139.00 && lng < 139.56) return "東京・多摩";
  if (lat < 35.58 && lng >= 138.95 && lng <= 139.80) return "神奈川";
  if (lat > 35.78 && lng >= 139.05 && lng <= 139.92) return "埼玉";
  if (lng > 139.88 && lat >= 34.98 && lat <= 36.00) return "千葉";
  return "首都圏近郊";
}

function makeSlug(str) {
  return String(str || "station")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "station";
}

function loadLegacyData() {
  const code = fs.readFileSync(path.join(ROOT_DIR, "data.js"), "utf-8");
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(code + "\nthis.EXPORT = { OPERATORS, LINES, STATIONS, EDGES, PRESET_QUERIES };", sb);
  return sb.EXPORT;
}

function extractLineEdgesFromN02(stFeats, rsFeats, groupResolve) {
  const adj = new Map();
  const addCoordEdge = (a, b, len) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ to: b, len });
    adj.get(b).push({ to: a, len });
  };

  const ptToGroups = new Map();
  for (const f of stFeats) {
    const g = groupResolve(f.properties.N02_005g);
    const coords = f.geometry.coordinates;
    for (const pt of coords) {
      const k = coordKey(pt);
      if (!ptToGroups.has(k)) ptToGroups.set(k, new Set());
      ptToGroups.get(k).add(g);
    }
    for (let i = 1; i < coords.length; i++) {
      addCoordEdge(coordKey(coords[i - 1]), coordKey(coords[i]), haversineKm(coords[i - 1], coords[i]));
    }
  }
  for (const f of rsFeats) {
    const coords = f.geometry.coordinates;
    for (let i = 1; i < coords.length; i++) {
      addCoordEdge(coordKey(coords[i - 1]), coordKey(coords[i]), haversineKm(coords[i - 1], coords[i]));
    }
  }

  const edges = new Map();
  for (const f of stFeats) {
    const startG = groupResolve(f.properties.N02_005g);
    const q = [];
    const dist = new Map();
    for (const pt of f.geometry.coordinates) {
      const k = coordKey(pt);
      if (!dist.has(k)) {
        dist.set(k, 0);
        q.push(k);
      }
    }
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      const d = dist.get(u);
      if (d > 45) continue;
      const gs = ptToGroups.get(u);
      if (gs && !gs.has(startG)) {
        for (const targetG of gs) {
          const [a, b] = startG < targetG ? [startG, targetG] : [targetG, startG];
          const ek = `${a}|${b}`;
          if (!edges.has(ek) || d < edges.get(ek)) edges.set(ek, d);
        }
        continue;
      }
      for (const nb of adj.get(u) || []) {
        const nd = d + nb.len;
        if (!dist.has(nb.to) || nd < dist.get(nb.to)) {
          dist.set(nb.to, nd);
          q.push(nb.to);
        }
      }
    }
  }
  return edges;
}

async function main() {
  const args = process.argv.slice(2);
  const n02Idx = args.indexOf("--n02-dir");
  const customN02Dir = n02Idx >= 0 ? args[n02Idx + 1] : null;

  const legacy = loadLegacyData();
  const dictData = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n-dict.json"), "utf-8"));
  const seedData = JSON.parse(fs.readFileSync(path.join(__dirname, "kanto-i18n-seed.json"), "utf-8"));
  const linesMetaBundle = JSON.parse(fs.readFileSync(path.join(__dirname, "kanto-lines-meta.json"), "utf-8"));
  const n02LinesMeta = linesMetaBundle.n02Lines;

  const [odpt6, n02Paths] = await Promise.all([loadOdpt6Operators(), ensureN02Files(customN02Dir)]);

  const odptStationI18n = new Map();
  for (const op of Object.values(odpt6)) {
    for (const r of op.railways || []) {
      for (const s of r["odpt:stationOrder"] || []) {
        const t = s["odpt:stationTitle"] || {};
        const ja = normName(t.ja);
        if (!ja) continue;
        const cur = odptStationI18n.get(ja) || {};
        if (t["ja-Hrkt"] && !cur.kana) cur.kana = t["ja-Hrkt"];
        if (t.en && !cur.en) cur.en = t.en;
        if (t["zh-Hans"] && !cur["zh-Hans"]) cur["zh-Hans"] = t["zh-Hans"];
        if (t["zh-Hant"] && !cur["zh-Hant"]) cur["zh-Hant"] = t["zh-Hant"];
        if (t.ko && !cur.ko) cur.ko = t.ko;
        odptStationI18n.set(ja, cur);
      }
    }
  }

  const stGeo = JSON.parse(fs.readFileSync(n02Paths.stPath, "utf-8"));
  const rsGeo = JSON.parse(fs.readFileSync(n02Paths.rsPath, "utf-8"));
  const groupResolve = (g) => GROUP_MERGE_MAP[g] || g;

  const groupMap = new Map();
  const stFeatsByLine = new Map();
  for (const f of stGeo.features) {
    const { N02_003, N02_004, N02_005, N02_005g } = f.properties;
    const lineKey = `${N02_004}::${N02_003}`;
    if (!n02LinesMeta[lineKey]) continue;
    if (N02_004 === "東日本旅客鉄道" && EXCLUDED_JR_LINES.has(N02_003)) continue;
    const coords = f.geometry.coordinates;
    const pt = Array.isArray(coords[0]) ? coords[0] : coords;
    if (pt[1] < BBOX.minLat || pt[1] > BBOX.maxLat || pt[0] < BBOX.minLng || pt[0] > BBOX.maxLng) continue;

    const g = groupResolve(N02_005g);
    const rawName = normName(N02_005);
    if (!groupMap.has(g)) {
      groupMap.set(g, {
        g,
        rawName,
        latSum: 0,
        lngSum: 0,
        n: 0,
        lineKeys: new Set()
      });
    }
    const entry = groupMap.get(g);
    entry.latSum += pt[1];
    entry.lngSum += pt[0];
    entry.n++;
    entry.lineKeys.add(lineKey);

    if (!stFeatsByLine.has(lineKey)) stFeatsByLine.set(lineKey, []);
    stFeatsByLine.get(lineKey).push(f);
  }

  // Legacy 200 stations -> N02 group mapping (idempotent even after data.js expansion)
  const legacyByExactName = new Map();
  const legacyByNormName = new Map();
  for (const st of legacy.STATIONS) {
    legacyByExactName.set(st.name, st);
    const nn = normName(st.name);
    if (!legacyByNormName.has(nn) || !st.name.includes("（")) {
      legacyByNormName.set(nn, st);
    }
  }

  const groupToStationId = new Map();
  const usedIds = new Set();
  for (const st of legacy.STATIONS) {
    usedIds.add(st.id);
    if (LEGACY_GROUP_PIN[st.id]) {
      groupToStationId.set(LEGACY_GROUP_PIN[st.id], st.id);
    }
  }
  for (const [g, info] of groupMap) {
    if (groupToStationId.has(g)) continue;
    const disambigName = DISAMBIGUATE_NAME_BY_GROUP[g];
    if (disambigName) {
      const exactHit = legacyByExactName.get(disambigName);
      if (exactHit) groupToStationId.set(g, exactHit.id);
      continue;
    }
    const leg = legacyByNormName.get(info.rawName);
    if (leg && !LEGACY_GROUP_PIN[leg.id]) {
      groupToStationId.set(g, leg.id);
    }
  }

  const stationById = new Map();
  const legacyDictStations = dictData.stations || {};

  // First register all legacy stations preserving IDs and 5-lang maps
  for (const leg of legacy.STATIONS) {
    const dictSt = legacyDictStations[leg.id];
    const i18n = buildStationI18n(leg.name, { ...leg, ...(dictSt || {}) }, null, null, null);
    stationById.set(leg.id, {
      id: leg.id,
      name: leg.name,
      kana: leg.kana || i18n.kana,
      area: leg.area,
      barrierFree: leg.barrierFree || "",
      names: i18n.names,
      areas: dictSt?.areas || { ja: leg.area, en: leg.area, "zh-Hans": leg.area, "zh-Hant": leg.area, ko: leg.area },
      ...(leg.barrierFree
        ? {
            barrierFrees:
              dictSt?.barrierFrees || {
                ja: leg.barrierFree,
                en: leg.barrierFree,
                "zh-Hans": leg.barrierFree,
                "zh-Hant": leg.barrierFree,
                ko: leg.barrierFree
              }
          }
        : {})
    });
  }

  // Register coordinates onto stations and add new N02 stations
  const coordsByStationId = new Map();
  for (const [g, info] of groupMap) {
    const lat = info.latSum / info.n;
    const lng = info.lngSum / info.n;
    let stId = groupToStationId.get(g);
    if (!stId) {
      const displayName = DISAMBIGUATE_NAME_BY_GROUP[g] || info.rawName;
      const odpt = odptStationI18n.get(info.rawName);
      const seed = seedData[info.rawName];
      const i18n = buildStationI18n(displayName, null, odpt, seed, null);
      let baseSlug = makeSlug(i18n.names.en || kanaToHepburn(i18n.kana));
      stId = baseSlug;
      let suffix = 2;
      while (usedIds.has(stId)) {
        stId = `${baseSlug}_${suffix++}`;
      }
      usedIds.add(stId);
      groupToStationId.set(g, stId);

      const areaJa = classifyArea(lat, lng);
      stationById.set(stId, {
        id: stId,
        name: displayName,
        kana: i18n.kana,
        area: areaJa,
        barrierFree: "",
        names: i18n.names,
        areas: AREA_I18N[areaJa] || AREA_I18N["首都圏近郊"]
      });
    }
    coordsByStationId.set(stId, [lng, lat]);
  }

  // Group RailroadSection by lineKey
  const rsFeatsByLine = new Map();
  for (const f of rsGeo.features) {
    const lineKey = `${f.properties.N02_004}::${f.properties.N02_003}`;
    if (!n02LinesMeta[lineKey]) continue;
    if (!rsFeatsByLine.has(lineKey)) rsFeatsByLine.set(lineKey, []);
    rsFeatsByLine.get(lineKey).push(f);
  }

  const edgeMap = new Map();
  const addUndirectedEdge = (fromId, toId, lineId, minutes, km) => {
    if (!fromId || !toId || fromId === toId) return;
    if (!stationById.has(fromId) || !stationById.has(toId)) return;
    const [a, b] = fromId < toId ? [fromId, toId] : [toId, fromId];
    const key = `${a}|${b}|${lineId}`;
    const cleanKm = Math.max(0.1, Math.round(km * 10) / 10);
    const cleanMin = Math.max(1, Math.round(minutes));
    const prev = edgeMap.get(key);
    if (!prev || cleanKm < prev.km) {
      edgeMap.set(key, { from: a, to: b, line: lineId, minutes: cleanMin, km: cleanKm });
    }
  };

  // 1. Preserve Toei 6 lines + TOEI_BUS_MAIN + KEIO_BUS_LINE from data.js
  const TOEI_RAIL_IDS = new Set([
    "TOEI_ASAKUSA", "TOEI_MITA", "TOEI_SHINJUKU", "TOEI_OEDO", "TOEI_ARAKAWA", "TOEI_TONERI",
    "TOEI_BUS_MAIN", "KEIO_BUS_LINE"
  ]);
  for (const e of legacy.EDGES) {
    if (TOEI_RAIL_IDS.has(e.line)) {
      addUndirectedEdge(e.from, e.to, e.line, e.minutes, e.km);
    }
  }

  // 2. Build edges for all non-Toei N02 lines
  for (const [lineKey, stFeats] of stFeatsByLine) {
    const meta = n02LinesMeta[lineKey];
    if (!meta || TOEI_RAIL_IDS.has(meta.id)) continue;
    const rsFeats = rsFeatsByLine.get(lineKey) || [];
    const n02Edges = extractLineEdgesFromN02(stFeats, rsFeats, groupResolve);
    for (const [pairKey, distKm] of n02Edges) {
      const [gA, gB] = pairKey.split("|");
      const idA = groupToStationId.get(gA);
      const idB = groupToStationId.get(gB);
      if (!idA || !idB) continue;
      const km = Math.max(0.2, distKm);
      const minutes = Math.max(1, Math.round(km / (meta.speed || 0.65) + 0.35));
      addUndirectedEdge(idA, idB, meta.id, minutes, km);
    }
  }

  // 3. Verify & supplement ODPT 5 operators' stationOrder
  const stationIdsByNormName = new Map();
  for (const st of stationById.values()) {
    const n = normName(st.name);
    if (!stationIdsByNormName.has(n)) stationIdsByNormName.set(n, []);
    stationIdsByNormName.get(n).push(st.id);
  }
  const odptLineIdMap = {
    "odpt.Railway:TokyoMetro.Ginza": "METRO_GINZA",
    "odpt.Railway:TokyoMetro.Marunouchi": "METRO_MARUNOUCHI",
    "odpt.Railway:TokyoMetro.MarunouchiBranch": "METRO_MARUNOUCHI_BRANCH",
    "odpt.Railway:TokyoMetro.Hibiya": "METRO_HIBIYA",
    "odpt.Railway:TokyoMetro.Tozai": "METRO_TOZAI",
    "odpt.Railway:TokyoMetro.Chiyoda": "METRO_CHIYODA",
    "odpt.Railway:TokyoMetro.Yurakucho": "METRO_YURAKUCHO",
    "odpt.Railway:TokyoMetro.Hanzomon": "METRO_HANZOMON",
    "odpt.Railway:TokyoMetro.Namboku": "METRO_NAMBOKU",
    "odpt.Railway:TokyoMetro.Fukutoshin": "METRO_FUKUTOSHIN",
    "odpt.Railway:Yurikamome.Yurikamome": "YURIKAMOME_LINE",
    "odpt.Railway:TWR.Rinkai": "TWR_RINKAI",
    "odpt.Railway:MIR.TsukubaExpress": "MIR_TX",
    "odpt.Railway:TamaMonorail.TamaMonorail": "TAMA_MONORAIL_LINE"
  };
  const resolveOdptStationId = (opData, orderItem) => {
    const rawTitle = String(orderItem?.["odpt:stationTitle"]?.ja || "")
      .replace(/〈.*?〉/g, "")
      .replace(/\u9EB9/g, "麹");
    const n = normName(rawTitle);
    const ids = stationIdsByNormName.get(n) || [];
    if (ids.length === 1) return ids[0];
    if (ids.length > 1) {
      const stObj = (opData.stations || []).find((s) => s["owl:sameAs"] === orderItem["odpt:station"]);
      const geo =
        stObj && typeof stObj["geo:long"] === "number" && typeof stObj["geo:lat"] === "number"
          ? [stObj["geo:long"], stObj["geo:lat"]]
          : null;
      if (geo) {
        let bestId = null;
        let bestDist = Infinity;
        for (const id of ids) {
          const c = coordsByStationId.get(id);
          if (!c) continue;
          const d = haversineKm(geo, c);
          if (d < bestDist) {
            bestDist = d;
            bestId = id;
          }
        }
        if (bestId && bestDist <= 1.0) return bestId;
      }
    }
    return null;
  };
  for (const opKey of ["TokyoMetro", "Yurikamome", "TWR", "MIR", "TamaMonorail"]) {
    const opData = odpt6[opKey];
    if (!opData) continue;
    for (const r of opData.railways || []) {
      const lineId = odptLineIdMap[r["owl:sameAs"]];
      if (!lineId) continue;
      const order = (r["odpt:stationOrder"] || []).slice().sort((a, b) => a["odpt:index"] - b["odpt:index"]);
      for (let i = 1; i < order.length; i++) {
        const idA = resolveOdptStationId(opData, order[i - 1]);
        const idB = resolveOdptStationId(opData, order[i]);
        if (!idA || !idB || idA === idB) continue;
        const [a, b] = idA < idB ? [idA, idB] : [idB, idA];
        const key = `${a}|${b}|${lineId}`;
        if (!edgeMap.has(key)) {
          const cA = coordsByStationId.get(a);
          const cB = coordsByStationId.get(b);
          const km = cA && cB ? Math.max(0.3, haversineKm(cA, cB) * 1.15) : 1.2;
          addUndirectedEdge(a, b, lineId, Math.max(1, Math.round(km / 0.58 + 0.35)), km);
        }
      }
    }
  }

  // 3b. Supplement JR Yamanote / Chuo / Joban missing N02 track segments
  for (const e of SUPPLEMENTAL_RAIL_EDGES) {
    addUndirectedEdge(e.from, e.to, e.line, e.minutes, e.km);
  }

  // 4. Add TRANSFER_WALK_LINE edges for curated hubs + proximity (<= 0.35km without existing rail link)
  const railPairExists = new Set();
  for (const e of edgeMap.values()) {
    railPairExists.add(`${e.from}|${e.to}`);
  }
  const stationIdByExactName = new Map();
  for (const st of stationById.values()) {
    if (!stationIdByExactName.has(st.name)) stationIdByExactName.set(st.name, st.id);
  }
  const findIdByNameOrNorm = (label) => {
    if (stationIdByExactName.has(label)) return stationIdByExactName.get(label);
    const ids = stationIdsByNormName.get(normName(label));
    return ids && ids.length === 1 ? ids[0] : null;
  };
  for (const [nameA, nameB] of EXPLICIT_TRANSFER_PAIRS) {
    const idA = findIdByNameOrNorm(nameA);
    const idB = findIdByNameOrNorm(nameB);
    if (!idA || !idB || idA === idB) continue;
    const cA = coordsByStationId.get(idA);
    const cB = coordsByStationId.get(idB);
    const km = cA && cB ? Math.max(0.1, haversineKm(cA, cB)) : 0.3;
    const min = Math.max(2, Math.round(km * 12));
    addUndirectedEdge(idA, idB, "TRANSFER_WALK_LINE", min, km);
  }

  const coordList = [...coordsByStationId.entries()];
  for (let i = 0; i < coordList.length; i++) {
    const [idA, cA] = coordList[i];
    for (let j = i + 1; j < coordList.length; j++) {
      const [idB, cB] = coordList[j];
      if (Math.abs(cA[1] - cB[1]) > 0.004 || Math.abs(cA[0] - cB[0]) > 0.005) continue;
      const d = haversineKm(cA, cB);
      if (d > 0.35) continue;
      const [u, v] = idA < idB ? [idA, idB] : [idB, idA];
      if (railPairExists.has(`${u}|${v}`)) continue;
      addUndirectedEdge(u, v, "TRANSFER_WALK_LINE", Math.max(2, Math.round(d * 12)), Math.max(0.1, d));
    }
  }

  // 5. Assemble active lines & verify connectivity
  const finalEdges = [...edgeMap.values()];
  const usedLineIds = new Set(finalEdges.map((e) => e.line));
  const usedStationIds = new Set();
  for (const e of finalEdges) {
    usedStationIds.add(e.from);
    usedStationIds.add(e.to);
  }

  const finalLines = {};
  for (const line of Object.values(linesMetaBundle.staticLines)) {
    if (usedLineIds.has(line.id)) finalLines[line.id] = line;
  }
  for (const line of Object.values(n02LinesMeta)) {
    if (usedLineIds.has(line.id) && !finalLines[line.id]) {
      const { speed, ...rest } = line;
      finalLines[line.id] = rest;
    }
  }

  const finalStations = [...stationById.values()].filter((s) => usedStationIds.has(s.id));
  const usedOpIds = new Set(Object.values(finalLines).map((l) => l.operator));
  const finalOperators = {};
  for (const [opId, op] of Object.entries(KANTO_OPERATORS)) {
    if (usedOpIds.has(opId)) finalOperators[opId] = op;
  }

  // Assert 5-language completeness & legacy IDs
  for (const st of legacy.STATIONS) {
    if (!usedStationIds.has(st.id)) {
      throw new Error(`Legacy station missing or disconnected: ${st.id}`);
    }
  }
  for (const s of finalStations) {
    for (const l of SUPPORTED_LOCALES) {
      if (!s.names?.[l]) throw new Error(`Station ${s.id} missing names.${l}`);
    }
  }

  const outPath = path.join(ROOT_DIR, "transit-data.json");
  const payload = {
    updatedAt: new Date().toISOString(),
    operators: finalOperators,
    lines: finalLines,
    stations: finalStations,
    edges: finalEdges
  };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");

  // Sync scripts/i18n-dict.json & data.js (under 500 lines) for Web & update-data.js consistency
  const nextDict = {
    locales: SUPPORTED_LOCALES,
    operators: Object.fromEntries(Object.entries(finalOperators).map(([id, o]) => [id, { names: o.names }])),
    lines: Object.fromEntries(Object.entries(finalLines).map(([id, l]) => [id, l.dirHints ? { names: l.names, dirHints: l.dirHints } : { names: l.names }])),
    stations: Object.fromEntries(finalStations.map((s) => {
      const entry = { names: s.names };
      if (s.areas) entry.areas = s.areas;
      if (s.barrierFrees) entry.barrierFrees = s.barrierFrees;
      return [s.id, entry];
    }))
  };
  fs.writeFileSync(path.join(__dirname, "i18n-dict.json"), JSON.stringify(nextDict, null, 2) + "\n", "utf-8");

  const chunk = (arr, n) => {
    const out = [];
    for (let i = 0; i < arr.length; i += n) out.push("  " + arr.slice(i, i + n).map((x) => JSON.stringify(x)).join(", "));
    return out.join(",\n");
  };
  const compactOps = Object.fromEntries(Object.entries(finalOperators).map(([id, { names, ...rest }]) => [id, rest]));
  const compactLines = Object.fromEntries(Object.entries(finalLines).map(([id, { names, dirHints, ...rest }]) => [id, rest]));
  const compactStations = finalStations.map(({ id, name, kana, area, barrierFree }) => ({ id, name, kana, area, barrierFree }));
  const dataJsContent = [
    "// ============================================================================",
    "// 都営交通＋首都圏全域（N02＋ODPT統合）路線・駅・運賃データセット（自動生成）",
    "// 出典: 国土交通省「国土数値情報（鉄道データ N02）」（CC BY 4.0）加工 / ODPT",
    "// ============================================================================",
    "",
    `var OPERATORS = ${JSON.stringify(compactOps)};`,
    "",
    `var LINES = ${JSON.stringify(compactLines)};`,
    "",
    `var STATIONS = [\n${chunk(compactStations, 25)}\n];`,
    "",
    `var EDGES = [\n${chunk(finalEdges, 30)}\n];`,
    "",
    `var PRESET_QUERIES = ${JSON.stringify(legacy.PRESET_QUERIES, null, 2)};`,
    ""
  ].join("\n");
  fs.writeFileSync(path.join(ROOT_DIR, "data.js"), dataJsContent, "utf-8");

  console.log(
    `✅ 首都圏全駅データ生成完了: 事業者 ${Object.keys(finalOperators).length}社 / 路線 ${Object.keys(finalLines).length}路線 / 駅 ${finalStations.length}駅 / 区間 ${finalEdges.length}区間`
  );
}

main().catch((err) => {
  console.error("❌ build-kanto-data 失敗:", err.message || err);
  process.exit(1);
});
