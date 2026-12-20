/**
 * 47都道府県 5言語辞書・略称・座標フォールバック判定 (nationwide-prefectures.js)
 */

const PREFECTURE_I18N = {
  "北海道": { short: "北海道", ja: "北海道", en: "Hokkaido", "zh-Hans": "北海道", "zh-Hant": "北海道", ko: "홋카이도" },
  "青森県": { short: "青森", ja: "青森県", en: "Aomori", "zh-Hans": "青森县", "zh-Hant": "青森縣", ko: "아오모리" },
  "岩手県": { short: "岩手", ja: "岩手県", en: "Iwate", "zh-Hans": "岩手县", "zh-Hant": "岩手縣", ko: "이와테" },
  "宮城県": { short: "宮城", ja: "宮城県", en: "Miyagi", "zh-Hans": "宫城县", "zh-Hant": "宮城縣", ko: "미야기" },
  "秋田県": { short: "秋田", ja: "秋田県", en: "Akita", "zh-Hans": "秋田县", "zh-Hant": "秋田縣", ko: "아키타" },
  "山形県": { short: "山形", ja: "山形県", en: "Yamagata", "zh-Hans": "山形县", "zh-Hant": "山形縣", ko: "야마가타" },
  "福島県": { short: "福島", ja: "福島県", en: "Fukushima", "zh-Hans": "福岛县", "zh-Hant": "福島縣", ko: "후쿠시마" },
  "茨城県": { short: "茨城", ja: "茨城県", en: "Ibaraki", "zh-Hans": "茨城县", "zh-Hant": "茨城縣", ko: "이바라키" },
  "栃木県": { short: "栃木", ja: "栃木県", en: "Tochigi", "zh-Hans": "栃木县", "zh-Hant": "櫪木縣", ko: "도치기" },
  "群馬県": { short: "群馬", ja: "群馬県", en: "Gunma", "zh-Hans": "群马县", "zh-Hant": "群馬縣", ko: "군마" },
  "埼玉県": { short: "埼玉", ja: "埼玉県", en: "Saitama", "zh-Hans": "埼玉县", "zh-Hant": "埼玉縣", ko: "사이타마" },
  "千葉県": { short: "千葉", ja: "千葉県", en: "Chiba", "zh-Hans": "千叶县", "zh-Hant": "千葉縣", ko: "지바" },
  "東京都": { short: "東京", ja: "東京都", en: "Tokyo", "zh-Hans": "东京都", "zh-Hant": "東京都", ko: "도쿄" },
  "神奈川県": { short: "神奈川", ja: "神奈川県", en: "Kanagawa", "zh-Hans": "神奈川县", "zh-Hant": "神奈川縣", ko: "가나가와" },
  "新潟県": { short: "新潟", ja: "新潟県", en: "Niigata", "zh-Hans": "新潟县", "zh-Hant": "新潟縣", ko: "니가타" },
  "富山県": { short: "富山", ja: "富山県", en: "Toyama", "zh-Hans": "富山县", "zh-Hant": "富山縣", ko: "도야마" },
  "石川県": { short: "石川", ja: "石川県", en: "Ishikawa", "zh-Hans": "石川县", "zh-Hant": "石川縣", ko: "이시카와" },
  "福井県": { short: "福井", ja: "福井県", en: "Fukui", "zh-Hans": "福井县", "zh-Hant": "福井縣", ko: "후쿠이" },
  "山梨県": { short: "山梨", ja: "山梨県", en: "Yamanashi", "zh-Hans": "山梨县", "zh-Hant": "山梨縣", ko: "야마나시" },
  "長野県": { short: "長野", ja: "長野県", en: "Nagano", "zh-Hans": "长野县", "zh-Hant": "長野縣", ko: "나가노" },
  "岐阜県": { short: "岐阜", ja: "岐阜県", en: "Gifu", "zh-Hans": "岐阜县", "zh-Hant": "岐阜縣", ko: "기후" },
  "静岡県": { short: "静岡", ja: "静岡県", en: "Shizuoka", "zh-Hans": "静冈县", "zh-Hant": "靜岡縣", ko: "시즈오카" },
  "愛知県": { short: "愛知", ja: "愛知県", en: "Aichi", "zh-Hans": "爱知县", "zh-Hant": "愛知縣", ko: "아이치" },
  "三重県": { short: "三重", ja: "三重県", en: "Mie", "zh-Hans": "三重县", "zh-Hant": "三重縣", ko: "미에" },
  "滋賀県": { short: "滋賀", ja: "滋賀県", en: "Shiga", "zh-Hans": "滋贺县", "zh-Hant": "滋賀縣", ko: "시가" },
  "京都府": { short: "京都", ja: "京都府", en: "Kyoto", "zh-Hans": "京都府", "zh-Hant": "京都府", ko: "교토" },
  "大阪府": { short: "大阪", ja: "大阪府", en: "Osaka", "zh-Hans": "大阪府", "zh-Hant": "大阪府", ko: "오사카" },
  "兵庫県": { short: "兵庫", ja: "兵庫県", en: "Hyogo", "zh-Hans": "兵库县", "zh-Hant": "兵庫縣", ko: "효고" },
  "奈良県": { short: "奈良", ja: "奈良県", en: "Nara", "zh-Hans": "奈良县", "zh-Hant": "奈良縣", ko: "나라" },
  "和歌山県": { short: "和歌山", ja: "和歌山県", en: "Wakayama", "zh-Hans": "和歌山县", "zh-Hant": "和歌山縣", ko: "와카야마" },
  "鳥取県": { short: "鳥取", ja: "鳥取県", en: "Tottori", "zh-Hans": "鸟取县", "zh-Hant": "鳥取縣", ko: "돗토리" },
  "島根県": { short: "島根", ja: "島根県", en: "Shimane", "zh-Hans": "岛根县", "zh-Hant": "島根縣", ko: "시마네" },
  "岡山県": { short: "岡山", ja: "岡山県", en: "Okayama", "zh-Hans": "冈山县", "zh-Hant": "岡山縣", ko: "오카야마" },
  "広島県": { short: "広島", ja: "広島県", en: "Hiroshima", "zh-Hans": "广岛县", "zh-Hant": "廣島縣", ko: "히로시마" },
  "山口県": { short: "山口", ja: "山口県", en: "Yamaguchi", "zh-Hans": "山口县", "zh-Hant": "山口縣", ko: "야마구치" },
  "徳島県": { short: "徳島", ja: "徳島県", en: "Tokushima", "zh-Hans": "德岛县", "zh-Hant": "德島縣", ko: "도쿠시마" },
  "香川県": { short: "香川", ja: "香川県", en: "Kagawa", "zh-Hans": "香川县", "zh-Hant": "香川縣", ko: "가가와" },
  "愛媛県": { short: "愛媛", ja: "愛媛県", en: "Ehime", "zh-Hans": "爱媛县", "zh-Hant": "愛媛縣", ko: "에히메" },
  "高知県": { short: "高知", ja: "高知県", en: "Kochi", "zh-Hans": "高知县", "zh-Hant": "高知縣", ko: "고치" },
  "福岡県": { short: "福岡", ja: "福岡県", en: "Fukuoka", "zh-Hans": "福冈县", "zh-Hant": "福岡縣", ko: "후쿠오카" },
  "佐賀県": { short: "佐賀", ja: "佐賀県", en: "Saga", "zh-Hans": "佐贺县", "zh-Hant": "佐賀縣", ko: "사가" },
  "長崎県": { short: "長崎", ja: "長崎県", en: "Nagasaki", "zh-Hans": "长崎县", "zh-Hant": "長崎縣", ko: "나가사키" },
  "熊本県": { short: "熊本", ja: "熊本県", en: "Kumamoto", "zh-Hans": "熊本县", "zh-Hant": "熊本縣", ko: "구마모토" },
  "大分県": { short: "大分", ja: "大分県", en: "Oita", "zh-Hans": "大分县", "zh-Hant": "大分縣", ko: "오이타" },
  "宮崎県": { short: "宮崎", ja: "宮崎県", en: "Miyazaki", "zh-Hans": "宫崎县", "zh-Hant": "宮崎縣", ko: "미야자키" },
  "鹿児島県": { short: "鹿児島", ja: "鹿児島県", en: "Kagoshima", "zh-Hans": "鹿儿岛县", "zh-Hant": "鹿兒島縣", ko: "가고시마" },
  "沖縄県": { short: "沖縄", ja: "沖縄県", en: "Okinawa", "zh-Hans": "冲绳县", "zh-Hant": "沖繩縣", ko: "오키나와" }
};

function getPrefMeta(prefJa) {
  return (
    PREFECTURE_I18N[prefJa] || {
      short: String(prefJa || "日本").replace(/[都府県]$/, ""),
      ja: prefJa || "日本",
      en: "Japan",
      "zh-Hans": prefJa || "日本",
      "zh-Hant": prefJa || "日本",
      ko: "일본"
    }
  );
}

function getPrefAreasMap(prefJa) {
  const m = getPrefMeta(prefJa);
  return { ja: m.ja, en: m.en, "zh-Hans": m["zh-Hans"], "zh-Hant": m["zh-Hant"], ko: m.ko };
}

function classifyPrefectureFallback(lat, lng) {
  if (lat < 28) return "沖縄県";
  if (lat > 41.35) return "北海道";
  if (lat > 40.2) return "青森県";
  if (lng > 138.8 && lat >= 35.4 && lat <= 35.85) return "東京都";
  if (lng > 134.8 && lng < 135.8 && lat >= 34.4 && lat <= 34.9) return "大阪府";
  if (lng > 136.5 && lng < 137.6 && lat >= 34.6 && lat <= 35.4) return "愛知県";
  if (lng < 131.2 && lat >= 33.3 && lat <= 34.0) return "福岡県";
  return "東京都";
}

module.exports = {
  PREFECTURE_I18N,
  getPrefMeta,
  getPrefAreasMap,
  classifyPrefectureFallback
};
