/**
 * 首都圏駅・路線 5言語 (ja / en / zh-Hans / zh-Hant / ko) + kana 補完ヘルパー
 */

const KANA_OVERRIDES = {
  "弘明寺": "ぐみょうじ",
  "京成幕張本郷": "けいせいまくはりほんごう",
  "内宿": "うちじゅく",
  "原市": "はらいち",
  "加茂宮": "かものみや",
  "今羽": "こんば",
  "吉野原": "よしのはら",
  "東宮原": "ひがしみやはら",
  "羽貫": "はぬき",
  "志久": "しく",
  "江曾島": "えそじま",
  "川角": "かわかど",
  "向原": "むこうはら",
  "大塚駅前": "おおつかえきまえ",
  "王子駅前": "おうじえきまえ",
  "町屋駅前": "まちやえきまえ",
  "荒川一中前": "あらかわいっちゅうまえ",
  "飛鳥山": "あすかやま",
  "学習院下": "がくしゅういんした",
  "鬼子母神前": "きしぼじんまえ",
  "三ノ輪橋": "みのわばし"
};

const AREA_I18N = {
  "東京23区": {
    ja: "東京23区",
    en: "Tokyo 23 Wards",
    "zh-Hans": "东京23区",
    "zh-Hant": "東京23區",
    ko: "도쿄 23구"
  },
  "東京・多摩": {
    ja: "東京・多摩",
    en: "Tokyo Tama Area",
    "zh-Hans": "东京·多摩",
    "zh-Hant": "東京·多摩",
    ko: "도쿄·다마"
  },
  "神奈川": {
    ja: "神奈川",
    en: "Kanagawa",
    "zh-Hans": "神奈川",
    "zh-Hant": "神奈川",
    ko: "가나가와"
  },
  "埼玉": {
    ja: "埼玉",
    en: "Saitama",
    "zh-Hans": "埼玉",
    "zh-Hant": "埼玉",
    ko: "사이타마"
  },
  "千葉": {
    ja: "千葉",
    en: "Chiba",
    "zh-Hans": "千叶",
    "zh-Hant": "千葉",
    ko: "지바"
  },
  "首都圏近郊": {
    ja: "首都圏近郊",
    en: "Greater Tokyo Suburbs",
    "zh-Hans": "首都圈近郊",
    "zh-Hant": "首都圈近郊",
    ko: "수도권 근교"
  }
};

function toHiragana(str) {
  return String(str || "").replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

const HEPBURN_DIGRAPHS = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  じゃ: "ja", じゅ: "ju", じょ: "jo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo",
  てぃ: "ti", でぃ: "di", じぇ: "je", ちぇ: "che", しぇ: "she",
  うぃ: "wi", うぇ: "we", うぉ: "wo", ヴぁ: "va", ヴぃ: "vi", ヴぇ: "ve", ヴぉ: "vo"
};

const HEPBURN_MONO = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  っ: "", ー: "", "・": " ", "･": " ", " ": " "
};

function kanaToHepburn(rawKana) {
  const s = toHiragana(rawKana).replace(/ヶ/g, "が");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "っ") {
      const next = HEPBURN_DIGRAPHS[s.slice(i + 1, i + 3)] || HEPBURN_MONO[s[i + 1]] || "";
      if (next) out += next[0] === "c" ? "t" : next[0];
      continue;
    }
    if (ch === "ん") {
      const next = HEPBURN_DIGRAPHS[s.slice(i + 1, i + 3)] || HEPBURN_MONO[s[i + 1]] || "";
      out += /^[bmp]/.test(next) ? "m" : "n";
      continue;
    }
    const di = s.slice(i, i + 2);
    if (HEPBURN_DIGRAPHS[di]) {
      out += HEPBURN_DIGRAPHS[di];
      i++;
    } else if (HEPBURN_MONO[ch] !== undefined) {
      out += HEPBURN_MONO[ch];
    } else if (/[a-zA-Z0-9\-]/.test(ch)) {
      out += ch;
    }
  }
  return out
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const HANGUL_MAP = {
  あ: "아", い: "이", う: "우", え: "에", お: "오",
  か: "카", き: "키", く: "쿠", け: "케", こ: "코",
  さ: "사", し: "시", す: "스", せ: "세", そ: "소",
  た: "타", ち: "치", つ: "쓰", て: "테", と: "토",
  な: "나", に: "니", ぬ: "누", ね: "네", の: "노",
  は: "하", ひ: "히", ふ: "후", へ: "헤", ほ: "호",
  ま: "마", み: "미", む: "무", め: "메", も: "모",
  や: "야", ゆ: "유", よ: "요",
  ら: "라", り: "리", る: "루", れ: "레", ろ: "로",
  わ: "와", を: "오",
  が: "가", ぎ: "기", ぐ: "구", げ: "게", ご: "고",
  ざ: "자", じ: "지", ず: "즈", ぜ: "제", ぞ: "조",
  だ: "다", ぢ: "지", づ: "즈", で: "데", ど: "도",
  ば: "바", び: "비", ぶ: "부", べ: "베", ぼ: "보",
  ぱ: "파", ぴ: "피", ぷ: "푸", ぺ: "페", ぽ: "포",
  きゃ: "캬", きゅ: "큐", きょ: "쿄",
  しゃ: "샤", しゅ: "슈", しょ: "쇼",
  ちゃ: "차", ちゅ: "추", ちょ: "초",
  にゃ: "냐", にゅ: "뉴", にょ: "뇨",
  ひゃ: "햐", ひゅ: "휴", ひょ: "효",
  みゃ: "먀", みゅ: "뮤", みょ: "묘",
  りゃ: "랴", りゅ: "류", りょ: "료",
  ぎゃ: "갸", ぎゅ: "규", ぎょ: "교",
  じゃ: "자", じゅ: "주", じょ: "조",
  びゃ: "뱌", びゅ: "뷰", びょ: "뵤",
  ぴゃ: "퍄", ぴゅ: "퓨", ぴょ: "표",
  ふぁ: "파", ふぃ: "피", ふぇ: "페", ふぉ: "포"
};

function kanaToHangul(rawKana) {
  const s = toHiragana(rawKana).replace(/ヶ/g, "が");
  const chars = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "ん" && chars.length > 0) {
      const prev = chars[chars.length - 1];
      const code = prev.charCodeAt(0);
      if (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 0) {
        chars[chars.length - 1] = String.fromCharCode(code + 4); // ㄴ batchim
        continue;
      }
      chars.push("응");
      continue;
    }
    if (ch === "っ" && chars.length > 0) {
      const prev = chars[chars.length - 1];
      const code = prev.charCodeAt(0);
      if (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 0) {
        chars[chars.length - 1] = String.fromCharCode(code + 19); // ㅅ batchim
      }
      continue;
    }
    if (ch === "ー" || ch === "・" || ch === "･") continue;
    const di = s.slice(i, i + 2);
    if (HANGUL_MAP[di]) {
      chars.push(HANGUL_MAP[di]);
      i++;
    } else if (HANGUL_MAP[ch]) {
      chars.push(HANGUL_MAP[ch]);
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      chars.push(ch);
    }
  }
  return chars.join("");
}

const JA_TO_ZH_HANS = {
  東: "东", 京: "京", 浜: "滨", 渋: "涩", 沢: "泽", 桜: "樱", 広: "广", 稲: "稻",
  亀: "龟", 楽: "乐", 関: "关", 豊: "丰", 橋: "桥", 島: "岛", 黒: "黑", 羽: "羽",
  鶴: "鹤", 馬: "马", 鴨: "鸭", 栄: "荣", 蔵: "藏", 浅: "浅", 駅: "站", 鉄: "铁",
  電: "电", 車: "车", 門: "门", 開: "开", 場: "场", 園: "园", 館: "馆", 塚: "冢",
  滝: "瀑", 竜: "龙", 龍: "龙", 辺: "边", 葉: "叶", 雲: "云", 飛: "飞", 鳥: "鸟",
  長: "长", 間: "间", 見: "见", 観: "观", 陽: "阳", 陰: "阴", 陸: "陆", 階: "阶",
  須: "须", 頭: "头", 顔: "颜", 飯: "饭", 飲: "饮", 養: "养", 魚: "鱼", 塩: "盐",
  麦: "麦", 麺: "面", 歯: "齿", 齢: "龄", 亀: "龟", 斎: "斋", 県: "县", 區: "区",
  区: "区", 國: "国", 国: "国", 學: "学", 学: "学", 實: "实", 実: "实", 寶: "宝",
  宝: "宝", 壽: "寿", 寿: "寿", 應: "应", 応: "应", 氣: "气", 気: "气", 灣: "湾",
  湾: "湾", 總: "总", 総: "总", 經: "经", 経: "经", 線: "线", 緣: "缘", 縁: "缘",
  藝: "艺", 芸: "艺", 藥: "药", 薬: "药", 號: "号", 号: "号", 鐵: "铁", 銀: "银",
  銭: "钱", 鎮: "镇", 霊: "灵", 靜: "静", 静: "静", 響: "响", 駒: "驹", 駿: "骏",
  高: "高", 鳴: "鸣", 鳳: "凤", 鷹: "鹰", 鹽: "盐", ヶ: "之", ノ: "之", ッ: ""
};

const JA_TO_ZH_HANT = {
  浜: "濱", 渋: "澀", 沢: "澤", 桜: "櫻", 広: "廣", 亀: "龜", 楽: "樂", 関: "關",
  豊: "豐", 駅: "站", 鉄: "鐵", 電: "電", 竜: "龍", 辺: "邊", 観: "觀", 養: "養",
  塩: "鹽", 麦: "麥", 歯: "齒", 齢: "齡", 斎: "齋", 県: "縣", 区: "區", 国: "國",
  学: "學", 実: "實", 宝: "寶", 寿: "壽", 応: "應", 気: "氣", 湾: "灣", 総: "總",
  経: "經", 縁: "緣", 芸: "藝", 薬: "藥", 号: "號", 静: "靜", ヶ: "之", ノ: "之"
};

function convertChars(str, table) {
  return String(str || "")
    .split("")
    .map((ch) => (table[ch] !== undefined ? table[ch] : ch))
    .join("");
}

function buildStationI18n(jaName, existingDictEntry, odptEntry, wikidataEntry, fallbackKana) {
  const overrideKana = KANA_OVERRIDES[jaName];
  const rawKana =
    overrideKana ||
    odptEntry?.kana ||
    wikidataEntry?.kana ||
    fallbackKana ||
    "";
  const hira = toHiragana(rawKana).replace(/えき$/, "").trim();
  const romaji = hira ? kanaToHepburn(hira) : "";
  const kanaField = existingDictEntry?.kana || [hira, romaji.toLowerCase().replace(/\s+/g, "")].filter(Boolean).join(" ") || jaName;

  const existingNames = existingDictEntry?.names || {};
  const ja = existingNames.ja || jaName;
  const en = existingNames.en || odptEntry?.en || wikidataEntry?.en || romaji || jaName;
  const zhHans =
    existingNames["zh-Hans"] ||
    odptEntry?.["zh-Hans"] ||
    wikidataEntry?.["zh-Hans"] ||
    convertChars(jaName, JA_TO_ZH_HANS) ||
    jaName;
  const zhHant =
    existingNames["zh-Hant"] ||
    odptEntry?.["zh-Hant"] ||
    wikidataEntry?.["zh-Hant"] ||
    convertChars(jaName, JA_TO_ZH_HANT) ||
    jaName;
  const ko =
    existingNames.ko ||
    odptEntry?.ko ||
    wikidataEntry?.ko ||
    (hira ? kanaToHangul(hira) : "") ||
    en;

  return {
    kana: kanaField,
    names: { ja, en, "zh-Hans": zhHans, "zh-Hant": zhHant, ko }
  };
}

module.exports = {
  AREA_I18N,
  toHiragana,
  kanaToHepburn,
  kanaToHangul,
  buildStationI18n
};
