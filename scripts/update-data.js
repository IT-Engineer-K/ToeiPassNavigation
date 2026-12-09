/**
 * 都営交通＆首都圏路線データ 手動更新・検証スクリプト (update-data.js)
 *
 * 使い方:
 *   node scripts/update-data.js
 *
 * 役割:
 *   ダイヤ改正や運賃改定があった際に実行すると、data.js の整合性チェックと
 *   JSON形式のデータバンドル (transit-data.json) を生成します。
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dataJsPath = path.join(__dirname, "..", "data.js");
const code = fs.readFileSync(dataJsPath, "utf-8");

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(code + "\nthis.EXPORT = { OPERATORS, LINES, STATIONS, EDGES, PRESET_QUERIES };", sandbox);

const { OPERATORS, LINES, STATIONS, EDGES, PRESET_QUERIES } = sandbox.EXPORT;

const stationIds = new Set();
let errors = 0;

// 駅IDの重複チェック
for (const st of STATIONS) {
  if (stationIds.has(st.id)) {
    console.error(`[エラー] 重複する駅ID: ${st.id}`);
    errors++;
  }
  stationIds.add(st.id);
}

// 路線の事業者参照チェック
for (const [lineId, line] of Object.entries(LINES)) {
  if (!OPERATORS[line.operator]) {
    console.error(`[エラー] 路線 ${lineId} に未登録の事業者ID: ${line.operator}`);
    errors++;
  }
}

// 区間の整合性チェック
const connectedStations = new Set();
for (const edge of EDGES) {
  if (!stationIds.has(edge.from)) {
    console.error(`[エラー] 未登録の出発駅ID: ${edge.from}`);
    errors++;
  }
  if (!stationIds.has(edge.to)) {
    console.error(`[エラー] 未登録の到着駅ID: ${edge.to}`);
    errors++;
  }
  if (!LINES[edge.line]) {
    console.error(`[エラー] 未登録の路線ID: ${edge.line}`);
    errors++;
  }
  if (typeof edge.minutes !== "number" || edge.minutes <= 0) {
    console.error(`[エラー] 不正な所要時間 (${edge.from} -> ${edge.to}): ${edge.minutes}`);
    errors++;
  }
  if (typeof edge.km !== "number" || edge.km <= 0) {
    console.error(`[エラー] 不正な距離 (${edge.from} -> ${edge.to}): ${edge.km}`);
    errors++;
  }
  connectedStations.add(edge.from);
  connectedStations.add(edge.to);
}

// プリセットの整合性チェック
for (const preset of PRESET_QUERIES) {
  if (!stationIds.has(preset.from) || !stationIds.has(preset.to)) {
    console.error(`[エラー] プリセットに未登録の駅ID: ${preset.label} (${preset.from} -> ${preset.to})`);
    errors++;
  }
}

// 孤立駅チェック
for (const st of STATIONS) {
  if (!connectedStations.has(st.id)) {
    console.warn(`[警告] 接続区間のない孤立駅: ${st.id} (${st.name})`);
  }
}

if (errors === 0) {
  const SUPPORTED_LOCALES = ["ja", "en", "zh-Hans", "zh-Hant", "ko"];
  const rootDir = path.join(__dirname, "..");
  const outPath = path.join(rootDir, "transit-data.json");
  const dictPath = path.join(__dirname, "i18n-dict.json");

  const loadJsonIfExists = (filePath) => {
    if (!fs.existsSync(filePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch (err) {
      console.warn(`[警告] JSON 読み込みをスキップ (${filePath}): ${err.message}`);
      return null;
    }
  };

  const dictData = loadJsonIfExists(dictPath);
  const existingData = loadJsonIfExists(outPath);

  const existingStationMap = new Map();
  if (existingData && Array.isArray(existingData.stations)) {
    for (const st of existingData.stations) {
      if (st && st.id) existingStationMap.set(st.id, st);
    }
  }

  const mergeLocaleMap = (baseJaText, ...sources) => {
    const merged = {};
    for (const src of sources) {
      if (!src || typeof src !== "object") continue;
      for (const lang of SUPPORTED_LOCALES) {
        const val = src[lang];
        if (typeof val === "string" && val.length > 0 && !merged[lang]) {
          merged[lang] = val;
        }
      }
      for (const [lang, val] of Object.entries(src)) {
        if (typeof val === "string" && val.length > 0 && !merged[lang]) {
          merged[lang] = val;
        }
      }
    }
    if (typeof baseJaText === "string" && baseJaText.length > 0 && !merged.ja) {
      merged.ja = baseJaText;
    }
    return merged;
  };

  const enrichedOperators = {};
  let fullOpI18n = 0;
  for (const [id, op] of Object.entries(OPERATORS)) {
    const dictOp = dictData?.operators?.[id];
    const prevOp = existingData?.operators?.[id];
    const names = mergeLocaleMap(op.name, op.names, dictOp?.names, prevOp?.names);
    if (SUPPORTED_LOCALES.every((l) => Boolean(names[l]))) fullOpI18n++;
    enrichedOperators[id] = Object.keys(names).length > 0 ? { ...op, names } : { ...op };
  }

  const enrichedLines = {};
  let fullLineI18n = 0;
  for (const [id, line] of Object.entries(LINES)) {
    const dictLine = dictData?.lines?.[id];
    const prevLine = existingData?.lines?.[id];
    const names = mergeLocaleMap(line.name, line.names, dictLine?.names, prevLine?.names);
    const dirHints = mergeLocaleMap(line.dirHint, line.dirHints, dictLine?.dirHints, prevLine?.dirHints);
    const hasNames = SUPPORTED_LOCALES.every((l) => Boolean(names[l]));
    const hasHints = !line.dirHint || SUPPORTED_LOCALES.every((l) => Boolean(dirHints[l]));
    if (hasNames && hasHints) fullLineI18n++;
    const nextLine = { ...line };
    if (Object.keys(names).length > 0) nextLine.names = names;
    if (Object.keys(dirHints).length > 0) nextLine.dirHints = dirHints;
    enrichedLines[id] = nextLine;
  }

  let fullStationI18n = 0;
  const enrichedStations = STATIONS.map((st) => {
    const dictSt = dictData?.stations?.[st.id];
    const prevSt = existingStationMap.get(st.id);
    const names = mergeLocaleMap(st.name, st.names, dictSt?.names, prevSt?.names);
    const areas = mergeLocaleMap(st.area, st.areas, dictSt?.areas, prevSt?.areas);
    const barrierFrees = mergeLocaleMap(
      st.barrierFree,
      st.barrierFrees,
      dictSt?.barrierFrees,
      prevSt?.barrierFrees
    );
    const hasNames = SUPPORTED_LOCALES.every((l) => Boolean(names[l]));
    const hasAreas = !st.area || SUPPORTED_LOCALES.every((l) => Boolean(areas[l]));
    const hasBf = !st.barrierFree || SUPPORTED_LOCALES.every((l) => Boolean(barrierFrees[l]));
    if (hasNames && hasAreas && hasBf) fullStationI18n++;

    const nextSt = { ...st };
    if (Object.keys(names).length > 0) nextSt.names = names;
    if (Object.keys(areas).length > 0) nextSt.areas = areas;
    if (Object.keys(barrierFrees).length > 0) nextSt.barrierFrees = barrierFrees;
    return nextSt;
  });

  console.log(`✅ データ検証完了: 事業者 ${Object.keys(OPERATORS).length}社 / 路線 ${Object.keys(LINES).length}路線 / 駅 ${STATIONS.length}駅 / 区間 ${EDGES.length}区間`);
  console.log(`🌐 5言語マップ保持: 事業者 ${fullOpI18n}/${Object.keys(OPERATORS).length}, 路線 ${fullLineI18n}/${Object.keys(LINES).length}, 駅 ${fullStationI18n}/${STATIONS.length}`);
  fs.writeFileSync(outPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    operators: enrichedOperators,
    lines: enrichedLines,
    stations: enrichedStations,
    edges: EDGES
  }, null, 2) + "\n", "utf-8");
  console.log(`📦 transit-data.json を出力しました: ${outPath}`);
} else {
  console.error(`❌ ${errors} 件のデータ不整合が見つかりました。`);
  process.exit(1);
}
