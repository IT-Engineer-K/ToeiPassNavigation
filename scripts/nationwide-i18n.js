/**
 * 全国駅・路線 5言語翻訳・同名補記ヘルパー (nationwide-i18n.js)
 */

const { toHiragana, kanaToHepburn, kanaToHangul } = require("./kanto-i18n-helper");
const { getPrefMeta } = require("./nationwide-prefectures");

const EXTRA_ZH_HANS = {
  駅: "站", 県: "县", 広: "广", 島: "岛", 浜: "滨", 沢: "泽", 桜: "樱", 橋: "桥",
  鳥: "鸟", 鶴: "鹤", 馬: "马", 鴨: "鸭", 竜: "龙", 龍: "龙", 辺: "边", 葉: "叶",
  雲: "云", 飛: "飞", 長: "长", 間: "间", 見: "见", 観: "观", 陽: "阳", 陰: "阴",
  陸: "陆", 階: "阶", 須: "须", 頭: "头", 顔: "颜", 飯: "饭", 飲: "饮", 養: "养",
  魚: "鱼", 塩: "盐", 麦: "麦", 麺: "面", 歯: "齿", 齢: "龄", 斎: "斋", 区: "区",
  國: "国", 国: "国", 學: "学", 学: "学", 實: "实", 実: "实", 寶: "宝", 宝: "宝",
  壽: "寿", 寿: "寿", 應: "应", 応: "应", 氣: "气", 気: "气", 灣: "湾", 湾: "湾",
  總: "总", 総: "总", 經: "经", 経: "经", 線: "线", 緣: "缘", 縁: "缘", 藝: "艺",
  芸: "艺", 藥: "药", 薬: "药", 號: "号", 号: "号", 鐵: "铁", 鉄: "铁", 銀: "银",
  銭: "钱", 鎮: "镇", 霊: "灵", 靜: "静", 静: "静", 響: "响", 駒: "驹", 駿: "骏",
  鳴: "鸣", 鳳: "凤", 鷹: "鹰", 鹽: "盐", 豊: "丰", 関: "关", 楽: "乐", 亀: "龟",
  黒: "黑", 栄: "荣", 蔵: "藏", 塚: "冢", 滝: "瀑", 稲: "稻", 渋: "涩", 東: "东",
  車: "车", 電: "电", 門: "门", 開: "开", 場: "场", 園: "园", 館: "馆", 岡: "冈",
  宮: "宫", 崎: "崎", 児: "儿", 潟: "潟", 縄: "绳", 阪: "阪", 堺: "堺", 賀: "贺",
  讃: "赞", 岐: "岐", 隠: "隐", 諏: "诹", 訪: "访", 釧: "钏", 函: "函", 網: "网",
  帯: "带", 勝: "胜", 築: "筑", 篠: "筱", 備: "备", 瀬: "濑", 湯: "汤", 温: "温",
  ヶ: "之", ノ: "之", ッ: ""
};

const EXTRA_ZH_HANT = {
  浜: "濱", 渋: "澀", 沢: "澤", 桜: "櫻", 広: "廣", 亀: "龜", 楽: "樂", 関: "關",
  豊: "豐", 駅: "站", 鉄: "鐵", 電: "電", 竜: "龍", 辺: "邊", 観: "觀", 養: "養",
  塩: "鹽", 麦: "麥", 歯: "齒", 齢: "齡", 斎: "齋", 県: "縣", 区: "區", 国: "國",
  学: "學", 実: "實", 宝: "寶", 寿: "壽", 応: "應", 気: "氣", 湾: "灣", 総: "總",
  経: "經", 縁: "緣", 芸: "藝", 薬: "藥", 号: "號", 静: "靜", 広: "廣", 児: "兒",
  帯: "帶", 勝: "勝", 築: "築", 備: "備", 湯: "湯", ヶ: "之", ノ: "之"
};

function convertChars(str, table) {
  return String(str || "")
    .split("")
    .map((ch) => (table[ch] !== undefined ? table[ch] : ch))
    .join("");
}

function buildDisambiguatedNames(baseNames, prefJa, extraTag) {
  if (!prefJa && !extraTag) return baseNames;
  const prefMeta = prefJa ? getPrefMeta(prefJa) : null;

  const jaSuffix = [prefMeta?.short, extraTag?.ja].filter(Boolean).join("・");
  const enSuffix = [prefMeta?.en, extraTag?.en].filter(Boolean).join(" / ");
  const zhHansSuffix = [prefMeta?.short ? convertChars(prefMeta.short, EXTRA_ZH_HANS) : "", extraTag?.["zh-Hans"]].filter(Boolean).join("·");
  const zhHantSuffix = [prefMeta?.short ? convertChars(prefMeta.short, EXTRA_ZH_HANT) : "", extraTag?.["zh-Hant"]].filter(Boolean).join("·");
  const koSuffix = [prefMeta?.ko, extraTag?.ko].filter(Boolean).join("·");

  return {
    ja: `${baseNames.ja}（${jaSuffix}）`,
    en: `${baseNames.en} (${enSuffix})`,
    "zh-Hans": `${baseNames["zh-Hans"]} (${zhHansSuffix})`,
    "zh-Hant": `${baseNames["zh-Hant"]} (${zhHantSuffix})`,
    ko: `${baseNames.ko}(${koSuffix})`
  };
}

function buildNationwideStationI18n(rawName, seedEntry) {
  const rawKana = seedEntry?.kana || rawName;
  const hira = toHiragana(rawKana).replace(/（.*?）/g, "").trim();
  const romaji = hira ? kanaToHepburn(hira) : "";
  const compactRomaji = romaji.toLowerCase().replace(/\s+/g, "");
  const kanaField = [hira, compactRomaji].filter(Boolean).join(" ") || rawName;

  const ja = rawName;
  const en = seedEntry?.en || romaji || rawName;
  const zhHans = seedEntry?.zhHans || convertChars(rawName, EXTRA_ZH_HANS) || rawName;
  const zhHant = seedEntry?.zhHant || convertChars(rawName, EXTRA_ZH_HANT) || rawName;
  const ko = seedEntry?.ko || (hira ? kanaToHangul(hira) : "") || en;

  return {
    kana: kanaField,
    baseNames: {
      ja: ja || rawName,
      en: en || rawName,
      "zh-Hans": zhHans || rawName,
      "zh-Hant": zhHant || rawName,
      ko: ko || en || rawName
    }
  };
}

function buildLineNames(jaName, opNames) {
  const cleanJa = String(jaName || "").trim();
  const zhHans = convertChars(cleanJa, EXTRA_ZH_HANS);
  const zhHant = convertChars(cleanJa, EXTRA_ZH_HANT);
  const baseEn = cleanJa.replace(/線$/, " Line").replace(/新幹線$/, " Shinkansen");
  const isAscii = /^[a-zA-Z0-9\s\-/.()]+$/.test(baseEn);
  const en = isAscii ? baseEn : `${opNames?.en || ""} ${cleanJa}`.trim();
  const ko = `${opNames?.ko || ""} ${cleanJa}`.trim();
  return {
    ja: cleanJa,
    en,
    "zh-Hans": zhHans,
    "zh-Hant": zhHant,
    ko
  };
}

module.exports = {
  convertChars,
  EXTRA_ZH_HANS,
  EXTRA_ZH_HANT,
  buildDisambiguatedNames,
  buildNationwideStationI18n,
  buildLineNames
};
