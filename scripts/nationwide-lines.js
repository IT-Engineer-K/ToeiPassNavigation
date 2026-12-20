/**
 * 全国597路線メタデータ解決・新幹線/在来線/路面/ケーブル速度＆5言語辞書 (nationwide-lines.js)
 */

const { kanaToHepburn, kanaToHangul } = require("./kanto-i18n-helper");
const { convertChars, EXTRA_ZH_HANS, EXTRA_ZH_HANT } = require("./nationwide-i18n");

function inferLineSpeed(cat1, cat2, opId) {
  if (cat2 === "1") return 3.2; // 新幹線 (~192 km/h average incl. stops)
  if (cat1 === "21") return 0.35; // 路面電車
  if (cat1 === "13") return 0.25; // 鋼索鉄道（ケーブルカー）
  if (cat1 === "14" || cat1 === "15" || cat1 === "22" || cat1 === "23" || cat1 === "24") return 0.55; // モノレール・新交通
  if (opId.endsWith("SUBWAY") || opId === "OSAKA_METRO" || opId === "METRO" || opId === "TOEI") return 0.58;
  if (opId === "JR" || opId.startsWith("JR_")) return 0.85;
  return 0.65;
}

function inferLineCode(opId, lineName, isShinkansen) {
  if (isShinkansen) return "新幹線";
  if (opId === "JR" || opId.startsWith("JR_")) return "JR";
  const shortMap = {
    OSAKA_METRO: "OM",
    KYOTO_SUBWAY: "KS",
    KOBE_SUBWAY: "KB",
    NAGOYA_SUBWAY: "NG",
    FUKUOKA_SUBWAY: "FK",
    SAPPORO_SUBWAY: "SP",
    SENDAI_SUBWAY: "SD",
    KINTETSU: "KT",
    HANKYU: "HK",
    HANSHIN: "HS",
    KEIHAN: "KH",
    NANKAI: "NK",
    MEITETSU: "MT",
    NISHITETSU: "NN",
    OKINAWA_MONORAIL: "YR",
    HIROSHIMA_TRAM: "HD"
  };
  if (shortMap[opId]) return shortMap[opId];
  return lineName.replace(/線$/, "").slice(0, 3) || "鉄";
}

function buildLineI18n(lineKey, rawLineName, displayName, opObj, lineKanaSeed) {
  const kana = lineKanaSeed[lineKey] || "";
  const isShinkansen = rawLineName.includes("新幹線");
  const enBase = kana ? kanaToHepburn(kana) : "";
  const hasOpPrefix = displayName !== rawLineName;
  const lineEn = enBase
    ? isShinkansen
      ? enBase.replace(/\s*Shinkansen$/i, "") + " Shinkansen"
      : enBase.replace(/\s*Sen$/i, "") + " Line"
    : rawLineName;
  const en = hasOpPrefix && opObj.names?.en ? `${opObj.names.en} ${lineEn}` : lineEn;
  const koBase = kana ? kanaToHangul(kana) : rawLineName;
  const ko = hasOpPrefix && opObj.names?.ko ? `${opObj.names.ko} ${koBase}` : koBase;
  return {
    ja: displayName,
    en: en.trim(),
    "zh-Hans": convertChars(displayName, EXTRA_ZH_HANS),
    "zh-Hant": convertChars(displayName, EXTRA_ZH_HANT),
    ko: ko.trim()
  };
}

function makeLineRegistry(kantoLinesBundle, operatorRegistry, lineKanaSeed = {}) {
  const staticLines = kantoLinesBundle.staticLines || {};
  const kantoN02Lines = kantoLinesBundle.n02Lines || {};
  const lineByN02Key = new Map();
  const usedLineIds = new Set(Object.keys(staticLines));

  for (const [k, meta] of Object.entries(kantoN02Lines)) {
    usedLineIds.add(meta.id);
    lineByN02Key.set(k, meta);
  }

  let autoLineIdx = 1;
  function resolveLine(n02OpName, n02LineName, cat1, cat2) {
    const lineKey = `${n02OpName}::${n02LineName}`;
    if (lineByN02Key.has(lineKey)) {
      return lineByN02Key.get(lineKey);
    }

    const opObj = operatorRegistry.resolveOperator(n02OpName, cat1, cat2);
    const isShinkansen = cat2 === "1";
    const speed = inferLineSpeed(cat1, cat2, opObj.id);
    const color = isShinkansen ? "#0284c7" : opObj.badgeColor;
    const code = inferLineCode(opObj.id, n02LineName, isShinkansen);
    const kana = lineKanaSeed[lineKey] || "";
    const enSlug = (kana ? kanaToHepburn(kana) : n02LineName)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    let lineId = enSlug ? `${opObj.id}_${enSlug}` : `${opObj.id}_L${autoLineIdx++}`;
    if (lineId.length > 48) lineId = lineId.slice(0, 48).replace(/_+$/g, "");
    let suffix = 2;
    const baseId = lineId;
    while (usedLineIds.has(lineId)) {
      lineId = `${baseId}_${suffix++}`;
    }
    usedLineIds.add(lineId);

    const displayName = n02LineName.startsWith(opObj.name) || isShinkansen
      ? n02LineName
      : `${opObj.names?.ja || opObj.name} ${n02LineName}`;

    const entry = {
      id: lineId,
      name: displayName,
      operator: opObj.id,
      color,
      code,
      speed,
      ...(isShinkansen ? { isShinkansen: true, requiresExpressSurcharge: true } : {}),
      names: buildLineI18n(lineKey, n02LineName, displayName, opObj, lineKanaSeed)
    };
    lineByN02Key.set(lineKey, entry);
    return entry;
  }

  return { staticLines, kantoN02Lines, resolveLine };
}

module.exports = { makeLineRegistry };
