/**
 * 全国177鉄道事業者マスタ・運賃・5言語辞書解決 (nationwide-operators.js)
 */

const { KANTO_OPERATORS } = require("./kanto-operators");
const {
  JR_EAST_EXTENDED,
  JR_EAST_LOCAL,
  JR_HONSHU_TRUNK,
  JR_WEST_URBAN_TABLE,
  JR_KYUSHU_TABLE,
  JR_HOKKAIDO_TABLE,
  JR_SHIKOKU_TABLE,
  MAJOR_URBAN_FARE_TABLES,
  NATIONWIDE_FARE_META,
  STANDARD_LOCAL_RAIL_FARE,
  STANDARD_TRAM_FARE,
  STANDARD_CABLE_FARE
} = require("./nationwide-fare-tables");
const { convertChars, EXTRA_ZH_HANS, EXTRA_ZH_HANT } = require("./nationwide-i18n");
const { kanaToHepburn, kanaToHangul } = require("./kanto-i18n-helper");

const N02_TO_CURATED_OP = {
  "東京都": { id: "TOEI" },
  "東京地下鉄": { id: "METRO" },
  "東日本旅客鉄道": { id: "JR" },
  "京王電鉄": { id: "KEIO" },
  "西武鉄道": { id: "SEIBU" },
  "東武鉄道": { id: "TOBU" },
  "東急電鉄": { id: "TOKYU" },
  "小田急電鉄": { id: "ODAKYU" },
  "京浜急行電鉄": { id: "KEIKYU" },
  "京成電鉄": { id: "KEISEI" },
  "ゆりかもめ": { id: "YURIKAMOME" },
  "東京臨海高速鉄道": { id: "TWR" },
  "首都圏新都市鉄道": { id: "MIR" },
  "多摩都市モノレール": { id: "TAMA_MONORAIL" },
  "相模鉄道": { id: "SOTETSU" },
  "北総鉄道": { id: "HOKUSO" },
  "東葉高速鉄道": { id: "TOYO_RAPID" },
  "埼玉高速鉄道": { id: "SAITAMA_RAILWAY" },
  "横浜高速鉄道": { id: "MINATOMIRAI" },
  "横浜市": { id: "YOKOHAMA_SUBWAY" },
  "江ノ島電鉄": { id: "ENODEN" },
  "湘南モノレール": { id: "SHONAN_MONORAIL" },
  "東京モノレール": { id: "TOKYO_MONORAIL" },
  "埼玉新都市交通": { id: "NEW_SHUTTLE" },
  "横浜シーサイドライン": { id: "SEASIDE_LINE" },
  "千葉都市モノレール": { id: "CHIBA_MONORAIL" },
  "芝山鉄道": { id: "SHIBAYAMA" },
  "流鉄": { id: "RYUTETSU" },
  "舞浜リゾートライン": { id: "DISNEY_RESORT" },
  "山万": { id: "YAMAMAN" },
  "小田急箱根": { id: "HAKONE_TOZAN" }
};

const NATIONWIDE_MAJOR_OPS = {
  "東海旅客鉄道": {
    id: "JR_CENTRAL",
    name: "JR東海",
    badgeColor: "#f97316",
    fareTable: JR_HONSHU_TRUNK,
    names: { ja: "JR東海", en: "JR Central", "zh-Hans": "JR东海", "zh-Hant": "JR東海", ko: "JR 도카이" }
  },
  "西日本旅客鉄道": {
    id: "JR_WEST",
    name: "JR西日本",
    badgeColor: "#0284c7",
    fareTable: JR_HONSHU_TRUNK,
    names: { ja: "JR西日本", en: "JR West", "zh-Hans": "JR西日本", "zh-Hant": "JR西日本", ko: "JR 서일본" }
  },
  "九州旅客鉄道": {
    id: "JR_KYUSHU",
    name: "JR九州",
    badgeColor: "#dc2626",
    fareTable: JR_KYUSHU_TABLE,
    names: { ja: "JR九州", en: "JR Kyushu", "zh-Hans": "JR九州", "zh-Hant": "JR九州", ko: "JR 규슈" }
  },
  "北海道旅客鉄道": {
    id: "JR_HOKKAIDO",
    name: "JR北海道",
    badgeColor: "#16a34a",
    fareTable: JR_HOKKAIDO_TABLE,
    names: { ja: "JR北海道", en: "JR Hokkaido", "zh-Hans": "JR北海道", "zh-Hant": "JR北海道", ko: "JR 홋카이도" }
  },
  "四国旅客鉄道": {
    id: "JR_SHIKOKU",
    name: "JR四国",
    badgeColor: "#0ea5e9",
    fareTable: JR_SHIKOKU_TABLE,
    names: { ja: "JR四国", en: "JR Shikoku", "zh-Hans": "JR四国", "zh-Hant": "JR四國", ko: "JR 시코쿠" }
  },
  "大阪市高速電気軌道": {
    id: "OSAKA_METRO",
    name: "Osaka Metro",
    badgeColor: "#0284c7",
    fareTable: MAJOR_URBAN_FARE_TABLES.OSAKA_METRO,
    names: { ja: "Osaka Metro", en: "Osaka Metro", "zh-Hans": "大阪Metro", "zh-Hant": "大阪Metro", ko: "오사카 메트로" }
  },
  "京都市": {
    id: "KYOTO_SUBWAY",
    name: "京都市営地下鉄",
    badgeColor: "#15803d",
    fareTable: MAJOR_URBAN_FARE_TABLES.KYOTO_SUBWAY,
    names: { ja: "京都市営地下鉄", en: "Kyoto Municipal Subway", "zh-Hans": "京都市营地铁", "zh-Hant": "京都市營地鐵", ko: "교토 시영 지하철" }
  },
  "神戸市": {
    id: "KOBE_SUBWAY",
    name: "神戸市営地下鉄",
    badgeColor: "#16a34a",
    fareTable: MAJOR_URBAN_FARE_TABLES.KOBE_SUBWAY,
    names: { ja: "神戸市営地下鉄", en: "Kobe Municipal Subway", "zh-Hans": "神户市营地铁", "zh-Hant": "神戶市營地鐵", ko: "고베 시영 지하철" }
  },
  "名古屋市": {
    id: "NAGOYA_SUBWAY",
    name: "名古屋市営地下鉄",
    badgeColor: "#7c3aed",
    fareTable: MAJOR_URBAN_FARE_TABLES.NAGOYA_SUBWAY,
    names: { ja: "名古屋市営地下鉄", en: "Nagoya Municipal Subway", "zh-Hans": "名古屋市营地铁", "zh-Hant": "名古屋市營地鐵", ko: "나고야 시영 지하철" }
  },
  "福岡市": {
    id: "FUKUOKA_SUBWAY",
    name: "福岡市地下鉄",
    badgeColor: "#0284c7",
    fareTable: MAJOR_URBAN_FARE_TABLES.FUKUOKA_SUBWAY,
    names: { ja: "福岡市地下鉄", en: "Fukuoka City Subway", "zh-Hans": "福冈市地铁", "zh-Hant": "福岡市地鐵", ko: "후쿠오카시 지하철" }
  },
  "札幌市": {
    id: "SAPPORO_SUBWAY",
    name: "札幌市営地下鉄",
    badgeColor: "#0d9488",
    fareTable: MAJOR_URBAN_FARE_TABLES.SAPPORO_SUBWAY,
    names: { ja: "札幌市営地下鉄", en: "Sapporo Municipal Subway", "zh-Hans": "札幌市营地铁", "zh-Hant": "札幌市營地鐵", ko: "삿포로 시영 지하철" }
  },
  "仙台市": {
    id: "SENDAI_SUBWAY",
    name: "仙台市地下鉄",
    badgeColor: "#0f766e",
    fareTable: MAJOR_URBAN_FARE_TABLES.SENDAI_SUBWAY,
    names: { ja: "仙台市地下鉄", en: "Sendai Subway", "zh-Hans": "仙台市地铁", "zh-Hant": "仙台市地鐵", ko: "센다이시 지하철" }
  },
  "近畿日本鉄道": {
    id: "KINTETSU",
    name: "近畿日本鉄道（近鉄）",
    badgeColor: "#dc2626",
    fareTable: MAJOR_URBAN_FARE_TABLES.KINTETSU,
    names: { ja: "近鉄", en: "Kintetsu Railway", "zh-Hans": "近铁", "zh-Hant": "近鐵", ko: "긴테쓰" }
  },
  "阪急電鉄": {
    id: "HANKYU",
    name: "阪急電鉄",
    badgeColor: "#7f1d1d",
    fareTable: MAJOR_URBAN_FARE_TABLES.HANKYU,
    names: { ja: "阪急電鉄", en: "Hankyu Railway", "zh-Hans": "阪急电铁", "zh-Hant": "阪急電鐵", ko: "한큐 전철" }
  },
  "阪神電気鉄道": {
    id: "HANSHIN",
    name: "阪神電気鉄道",
    badgeColor: "#1d4ed8",
    fareTable: MAJOR_URBAN_FARE_TABLES.HANSHIN,
    names: { ja: "阪神電車", en: "Hanshin Electric Railway", "zh-Hans": "阪神电铁", "zh-Hant": "阪神電鐵", ko: "한신 전철" }
  },
  "京阪電気鉄道": {
    id: "KEIHAN",
    name: "京阪電気鉄道",
    badgeColor: "#166534",
    fareTable: MAJOR_URBAN_FARE_TABLES.KEIHAN,
    names: { ja: "京阪電車", en: "Keihan Electric Railway", "zh-Hans": "京阪电铁", "zh-Hant": "京阪電鐵", ko: "게이한 전철" }
  },
  "南海電気鉄道": {
    id: "NANKAI",
    name: "南海電気鉄道",
    badgeColor: "#f97316",
    fareTable: MAJOR_URBAN_FARE_TABLES.NANKAI,
    names: { ja: "南海電鉄", en: "Nankai Electric Railway", "zh-Hans": "南海电铁", "zh-Hant": "南海電鐵", ko: "난카이 전철" }
  },
  "名古屋鉄道": {
    id: "MEITETSU",
    name: "名古屋鉄道（名鉄）",
    badgeColor: "#dc2626",
    fareTable: MAJOR_URBAN_FARE_TABLES.MEITETSU,
    names: { ja: "名鉄", en: "Meitetsu (Nagoya Railroad)", "zh-Hans": "名铁", "zh-Hant": "名鐵", ko: "메이테쓰" }
  },
  "西日本鉄道": {
    id: "NISHITETSU",
    name: "西日本鉄道（西鉄）",
    badgeColor: "#0284c7",
    fareTable: MAJOR_URBAN_FARE_TABLES.NISHITETSU,
    names: { ja: "西鉄", en: "Nishitetsu", "zh-Hans": "西铁", "zh-Hant": "西鐵", ko: "니시테쓰" }
  },
  "沖縄都市モノレール": {
    id: "OKINAWA_MONORAIL",
    name: "ゆいレール（沖縄都市モノレール）",
    badgeColor: "#e11d48",
    fareTable: MAJOR_URBAN_FARE_TABLES.OKINAWA_MONORAIL,
    names: { ja: "ゆいレール", en: "Yui Rail (Okinawa Monorail)", "zh-Hans": "冲绳都市单轨电车", "zh-Hant": "沖繩都市單軌電車", ko: "유이 레일" }
  },
  "広島電鉄": {
    id: "HIROSHIMA_TRAM",
    name: "広島電鉄",
    badgeColor: "#16a34a",
    fareTable: MAJOR_URBAN_FARE_TABLES.HIROSHIMA_TRAM,
    names: { ja: "広島電鉄", en: "Hiroshima Electric Railway", "zh-Hans": "广岛电铁", "zh-Hant": "廣島電鐵", ko: "히로시마 전철" }
  }
};

function shortOpTag(n02OpName) {
  const map = {
    "東京都": "都営",
    "東京地下鉄": "東京メトロ",
    "東日本旅客鉄道": "JR",
    "東海旅客鉄道": "JR",
    "西日本旅客鉄道": "JR",
    "九州旅客鉄道": "JR",
    "北海道旅客鉄道": "JR",
    "四国旅客鉄道": "JR",
    "大阪市高速電気軌道": "Osaka Metro",
    "名古屋鉄道": "名鉄",
    "近畿日本鉄道": "近鉄",
    "西日本鉄道": "西鉄",
    "京浜急行電鉄": "京急",
    "京阪電気鉄道": "京阪",
    "阪神電気鉄道": "阪神",
    "阪急電鉄": "阪急",
    "南海電気鉄道": "南海",
    "京福電気鉄道": "嵐電",
    "札幌市": "札幌市営",
    "京都市": "京都市営",
    "神戸市": "神戸市営",
    "名古屋市": "名古屋市営",
    "福岡市": "福岡市営",
    "仙台市": "仙台市営",
    "横浜市": "横浜市営",
    "広島高速交通": "アストラム",
    "神戸新交通": "新交通",
    "北九州高速鉄道": "モノレール",
    "広島電鉄": "広電",
    "一般社団法人札幌市交通事業振興公社": "札幌市電"
  };
  if (map[n02OpName]) return map[n02OpName];
  return n02OpName
    .replace(/電気鉄道|旅客鉄道|高速鉄道|都市モノレール|観光鉄道|鉄道|電鉄|電車|交通/g, "")
    .slice(0, 6) || n02OpName.slice(0, 6);
}

// 仕様書第1・3・5章準拠: 一部未確認・未実装加算/別体系・地方交通線未実装等により「概算」表示とすべき事業者
const ESTIMATED_OPERATORS = new Set([
  "KEIO",
  "SOTETSU",
  "HAKONE_TOZAN",
  "NEW_SHUTTLE",
  "SEASIDE_LINE",
  "KEIO_BUS",
  "TAMA_MONORAIL",
  "KOBE_SUBWAY",
  "KINTETSU",
  "HANKYU",
  "HANSHIN",
  "MEITETSU",
  "KEIHAN",
  "JR_CENTRAL",
  "JR_WEST",
  "JR_HOKKAIDO",
  "JR_KYUSHU",
  "JR_SHIKOKU"
]);

function makeOperatorRegistry(opKanaSeed = {}) {
  const operators = {};
  for (const [id, op] of Object.entries(KANTO_OPERATORS)) {
    const copy = JSON.parse(JSON.stringify(op));
    if (id === "JR") {
      copy.fareTable = JR_EAST_EXTENDED;
      copy.localFareTable = JR_EAST_LOCAL;
    }
    if (id !== "TRANSFER_WALK") {
      copy.fareAccuracy = ESTIMATED_OPERATORS.has(id) ? "estimated" : "exact";
    }
    operators[id] = copy;
  }

  let autoCounter = 1;
  const n02ToOpId = new Map();

  function resolveOperator(n02OpName, cat1, cat2) {
    if (n02ToOpId.has(n02OpName)) {
      return operators[n02ToOpId.get(n02OpName)];
    }

    const curated = N02_TO_CURATED_OP[n02OpName];
    if (curated && operators[curated.id]) {
      n02ToOpId.set(n02OpName, curated.id);
      return operators[curated.id];
    }

    const major = NATIONWIDE_MAJOR_OPS[n02OpName];
    if (major) {
      const meta = NATIONWIDE_FARE_META[major.id] || {};
      operators[major.id] = {
        id: major.id,
        name: major.name,
        isFreeWithToeiPass: false,
        badgeColor: major.badgeColor,
        fareAccuracy: ESTIMATED_OPERATORS.has(major.id) ? "estimated" : "exact",
        ...(meta.fareUpdatedAt ? { fareUpdatedAt: meta.fareUpdatedAt } : {}),
        ...(meta.barrierFreeIncluded !== undefined ? { barrierFreeIncluded: meta.barrierFreeIncluded } : {}),
        ...(meta.fareSource ? { fareSource: meta.fareSource } : {}),
        fareTable: major.fareTable,
        ...(major.id === "JR_WEST" ? { urbanFareTable: JR_WEST_URBAN_TABLE } : {}),
        names: major.names
      };
      n02ToOpId.set(n02OpName, major.id);
      return operators[major.id];
    }

    const cleanName = n02OpName
      .replace(/^一般社団法人|^一般財団法人/, "")
      .replace(/　/g, " ")
      .trim();
    const isTram = cat1 === "21";
    const isCable = cat1 === "13";
    const isThirdSector = cat2 === "5";
    const badgeColor = isCable ? "#7c3aed" : isTram ? "#0d9488" : isThirdSector ? "#0369a1" : "#475569";
    const fareTable = isCable ? STANDARD_CABLE_FARE : isTram ? STANDARD_TRAM_FARE : STANDARD_LOCAL_RAIL_FARE;

    const opKana = opKanaSeed[n02OpName] || "";
    const enRoman = opKana ? kanaToHepburn(opKana) : "";
    const asciiSlug = (enRoman || cleanName)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toUpperCase()
      .slice(0, 36);
    let opId = asciiSlug && asciiSlug.length >= 3 ? `OP_${asciiSlug}` : `LOCAL_OP_${String(autoCounter++).padStart(3, "0")}`;
    let suffix = 2;
    const baseOpId = opId;
    while (operators[opId]) {
      opId = `${baseOpId}_${suffix++}`;
    }

    const enName = /^[a-zA-Z0-9\s\-/.()]+$/.test(cleanName)
      ? cleanName
      : (enRoman || cleanName);
    const zhHans = convertChars(cleanName, EXTRA_ZH_HANS);
    const zhHant = convertChars(cleanName, EXTRA_ZH_HANT);
    const ko = (opKana ? kanaToHangul(opKana) : "") || cleanName;

    operators[opId] = {
      id: opId,
      name: cleanName,
      isFreeWithToeiPass: false,
      badgeColor,
      fareAccuracy: "estimated",
      fareTable,
      names: {
        ja: cleanName,
        en: enName,
        "zh-Hans": zhHans,
        "zh-Hant": zhHant,
        ko
      }
    };
    n02ToOpId.set(n02OpName, opId);
    return operators[opId];
  }

  return { operators, resolveOperator, shortOpTag, kanaToHepburn };
}

module.exports = { makeOperatorRegistry, shortOpTag };
