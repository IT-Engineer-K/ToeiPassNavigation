/**
 * 全国 JR6社・主要都市鉄道・地方私鉄標準概算 運賃テーブル定義 (nationwide-fare-tables.js)
 * 2026年12月時点の公式普通旅客運賃表および鉄道駅バリアフリー料金を反映。
 */

function sameTier(rows) {
  return rows.map(([maxKm, fare]) => ({ maxKm, ic: fare, ticket: fare }));
}

// JR東日本 2026年3月14日改定（電車特定区間・山手線内廃止、幹線一本化）
const JR_EAST_EXTENDED = [
  { maxKm: 3, ic: 155, ticket: 160 },
  { maxKm: 6, ic: 199, ticket: 200 },
  { maxKm: 10, ic: 209, ticket: 210 },
  { maxKm: 15, ic: 253, ticket: 260 },
  { maxKm: 20, ic: 341, ticket: 350 },
  { maxKm: 25, ic: 440, ticket: 440 },
  { maxKm: 30, ic: 528, ticket: 530 },
  { maxKm: 35, ic: 616, ticket: 620 },
  { maxKm: 40, ic: 715, ticket: 720 },
  { maxKm: 45, ic: 803, ticket: 810 },
  { maxKm: 50, ic: 902, ticket: 910 },
  { maxKm: 60, ic: 1034, ticket: 1040 },
  { maxKm: 70, ic: 1221, ticket: 1230 },
  { maxKm: 80, ic: 1408, ticket: 1410 },
  { maxKm: 90, ic: 1595, ticket: 1600 },
  { maxKm: 100, ic: 1782, ticket: 1790 },
  { maxKm: 120, ic: 2090, ticket: 2090 },
  { maxKm: 140, ic: 2420, ticket: 2420 },
  { maxKm: 160, ic: 2750, ticket: 2750 },
  { maxKm: 180, ic: 3190, ticket: 3190 },
  { maxKm: 200, ic: 3520, ticket: 3520 },
  { maxKm: 220, ic: 3850, ticket: 3850 },
  { maxKm: 240, ic: 4180, ticket: 4180 },
  { maxKm: 260, ic: 4620, ticket: 4620 },
  { maxKm: 280, ic: 5060, ticket: 5060 },
  { maxKm: 300, ic: 5390, ticket: 5390 },
  { maxKm: 320, ic: 5720, ticket: 5720 },
  { maxKm: 340, ic: 5940, ticket: 5940 },
  { maxKm: 360, ic: 6270, ticket: 6270 },
  { maxKm: 380, ic: 6600, ticket: 6600 },
  { maxKm: 400, ic: 6930, ticket: 6930 },
  { maxKm: 420, ic: 7260, ticket: 7260 },
  { maxKm: 440, ic: 7480, ticket: 7480 },
  { maxKm: 460, ic: 7810, ticket: 7810 },
  { maxKm: 480, ic: 8030, ticket: 8030 },
  { maxKm: 500, ic: 8360, ticket: 8360 },
  { maxKm: 520, ic: 8690, ticket: 8690 },
  { maxKm: 540, ic: 9020, ticket: 9020 },
  { maxKm: 560, ic: 9350, ticket: 9350 },
  { maxKm: 580, ic: 9570, ticket: 9570 },
  { maxKm: 600, ic: 9900, ticket: 9900 },
  { maxKm: 640, ic: 10230, ticket: 10230 },
  { maxKm: 680, ic: 10450, ticket: 10450 },
  { maxKm: 720, ic: 10780, ticket: 10780 },
  { maxKm: 760, ic: 11110, ticket: 11110 },
  { maxKm: 800, ic: 11440, ticket: 11440 },
  { maxKm: 840, ic: 11770, ticket: 11770 },
  { maxKm: 880, ic: 11990, ticket: 11990 },
  { maxKm: 920, ic: 12320, ticket: 12320 },
  { maxKm: 960, ic: 12650, ticket: 12650 },
  { maxKm: 1000, ic: 12980, ticket: 12980 },
  { maxKm: 1040, ic: 13310, ticket: 13310 },
  { maxKm: 1080, ic: 13640, ticket: 13640 },
  { maxKm: 1120, ic: 13860, ticket: 13860 },
  { maxKm: 1160, ic: 14190, ticket: 14190 },
  { maxKm: 1200, ic: 14520, ticket: 14520 }
];

// JR東日本 2026年3月14日改定 地方交通線（営業キロ別）
const JR_EAST_LOCAL = [
  { maxKm: 3, ic: 155, ticket: 160 },
  { maxKm: 6, ic: 199, ticket: 200 },
  { maxKm: 10, ic: 220, ticket: 220 },
  { maxKm: 15, ic: 253, ticket: 260 },
  { maxKm: 20, ic: 341, ticket: 350 },
  { maxKm: 23, ic: 440, ticket: 440 },
  { maxKm: 28, ic: 528, ticket: 530 },
  { maxKm: 32, ic: 616, ticket: 620 },
  { maxKm: 37, ic: 715, ticket: 720 },
  { maxKm: 41, ic: 803, ticket: 810 },
  { maxKm: 46, ic: 902, ticket: 910 },
  { maxKm: 55, ic: 1034, ticket: 1040 },
  { maxKm: 64, ic: 1221, ticket: 1230 },
  { maxKm: 73, ic: 1408, ticket: 1410 },
  { maxKm: 82, ic: 1595, ticket: 1600 },
  { maxKm: 91, ic: 1782, ticket: 1790 },
  { maxKm: 100, ic: 1980, ticket: 1980 },
  { maxKm: 110, ic: 2090, ticket: 2090 },
  { maxKm: 128, ic: 2420, ticket: 2420 },
  { maxKm: 146, ic: 2750, ticket: 2750 },
  { maxKm: 164, ic: 3190, ticket: 3190 },
  { maxKm: 182, ic: 3520, ticket: 3520 },
  { maxKm: 200, ic: 3850, ticket: 3850 },
  { maxKm: 219, ic: 4180, ticket: 4180 },
  { maxKm: 237, ic: 4620, ticket: 4620 },
  { maxKm: 255, ic: 5060, ticket: 5060 },
  { maxKm: 273, ic: 5390, ticket: 5390 },
  { maxKm: 291, ic: 5720, ticket: 5720 },
  { maxKm: 310, ic: 5940, ticket: 5940 },
  { maxKm: 328, ic: 6270, ticket: 6270 },
  { maxKm: 346, ic: 6600, ticket: 6600 },
  { maxKm: 364, ic: 6930, ticket: 6930 },
  { maxKm: 382, ic: 7260, ticket: 7260 },
  { maxKm: 400, ic: 7480, ticket: 7480 },
  { maxKm: 419, ic: 7810, ticket: 7810 },
  { maxKm: 437, ic: 8030, ticket: 8030 },
  { maxKm: 455, ic: 8360, ticket: 8360 },
  { maxKm: 473, ic: 8690, ticket: 8690 },
  { maxKm: 491, ic: 9020, ticket: 9020 },
  { maxKm: 510, ic: 9350, ticket: 9350 },
  { maxKm: 528, ic: 9570, ticket: 9570 },
  { maxKm: 546, ic: 9900, ticket: 9900 },
  { maxKm: 582, ic: 10120, ticket: 10120 },
  { maxKm: 619, ic: 10450, ticket: 10450 },
  { maxKm: 655, ic: 10780, ticket: 10780 },
  { maxKm: 691, ic: 11110, ticket: 11110 },
  { maxKm: 728, ic: 11440, ticket: 11440 },
  { maxKm: 764, ic: 11660, ticket: 11660 },
  { maxKm: 800, ic: 11990, ticket: 11990 },
  { maxKm: 837, ic: 12320, ticket: 12320 },
  { maxKm: 873, ic: 12650, ticket: 12650 },
  { maxKm: 910, ic: 12980, ticket: 12980 },
  { maxKm: 946, ic: 13310, ticket: 13310 },
  { maxKm: 982, ic: 13530, ticket: 13530 },
  { maxKm: 1019, ic: 13860, ticket: 13860 },
  { maxKm: 1055, ic: 14190, ticket: 14190 },
  { maxKm: 1091, ic: 14520, ticket: 14520 }
];

// JR東海・JR西日本 幹線運賃表（2019-10-01改定維持）
const JR_HONSHU_TRUNK = sameTier([
  [3, 150], [6, 190], [10, 200], [15, 240], [20, 330], [25, 420],
  [30, 510], [35, 590], [40, 680], [45, 770], [50, 860], [60, 990],
  [70, 1170], [80, 1340], [90, 1520], [100, 1690], [120, 1980],
  [140, 2310], [160, 2640], [180, 3080], [200, 3410], [220, 3740],
  [240, 4070], [260, 4510], [280, 4840], [300, 5170], [320, 5500],
  [340, 5720], [360, 6050], [380, 6380], [400, 6600], [420, 6930],
  [440, 7150], [460, 7480], [480, 7700], [500, 8030], [520, 8360],
  [540, 8580], [560, 8910], [580, 9130], [600, 9460], [640, 9790],
  [680, 10010], [720, 10340], [760, 10670], [800, 11000], [840, 11330],
  [880, 11550], [920, 11880], [960, 12210], [1000, 12540], [1040, 12870],
  [1080, 13200], [1120, 13420], [1160, 13750], [1200, 14080]
]);

// JR西日本 2025年4月1日改定 京阪神拡大電車特定区間（鉄道駅バリアフリー料金10円込）
const JR_WEST_URBAN_TABLE = sameTier([
  [3, 150], [6, 180], [10, 200], [15, 240], [20, 330], [25, 420],
  [30, 500], [35, 590], [40, 670], [45, 760], [50, 850], [60, 970],
  [70, 1130], [80, 1310], [90, 1470], [100, 1650], [120, 1890],
  [140, 2220], [160, 2550], [180, 2880], [200, 3210], [220, 3540],
  [240, 3870], [260, 4200], [280, 4530], [300, 4860], [320, 5190],
  [340, 5520], [360, 5740], [380, 5960], [400, 6290]
]);

// JR九州 2025年4月1日改定（幹線）
const JR_KYUSHU_TABLE = sameTier([
  [3, 200], [6, 240], [10, 270], [15, 340], [20, 450], [25, 560],
  [30, 660], [35, 760], [40, 870], [45, 990], [50, 1090], [60, 1300],
  [70, 1510], [80, 1730], [90, 1930], [100, 2130], [120, 2420],
  [140, 2860], [160, 3300], [180, 3740], [200, 4180], [220, 4510],
  [240, 4950], [260, 5390], [280, 5830], [300, 6270], [320, 6600],
  [340, 6820], [360, 7150], [380, 7480], [400, 7700], [420, 8030],
  [440, 8250], [460, 8580], [480, 8800], [500, 9130], [520, 9460],
  [540, 9680], [560, 10010], [580, 10230], [600, 10560], [640, 10890],
  [680, 11110], [720, 11440], [760, 11770], [800, 12100], [840, 12430],
  [880, 12650], [920, 12980], [960, 13310], [1000, 13640]
]);

// JR北海道 2025年4月1日改定（幹線）
const JR_HOKKAIDO_TABLE = sameTier([
  [3, 210], [6, 270], [10, 310], [15, 360], [20, 470], [25, 580],
  [30, 680], [35, 800], [40, 920], [45, 1040], [50, 1210], [60, 1380],
  [70, 1590], [80, 1800], [90, 2020], [100, 2240], [120, 2530],
  [140, 3080], [160, 3520], [180, 3960], [200, 4400], [220, 4840],
  [240, 5170], [260, 5610], [280, 5940], [300, 6270], [320, 6600],
  [340, 6820], [360, 7150], [380, 7480], [400, 7700], [420, 8030],
  [440, 8250], [460, 8580], [480, 8800], [500, 9130], [520, 9460],
  [540, 9680], [560, 10010], [580, 10230], [600, 10560], [640, 10890],
  [680, 11110], [720, 11440], [760, 11770], [800, 12100], [840, 12430],
  [880, 12650], [920, 12980], [960, 13310], [1000, 13640]
]);

// JR四国 2023年5月20日改定（幹線）
const JR_SHIKOKU_TABLE = sameTier([
  [3, 190], [6, 240], [10, 280], [15, 330], [20, 430], [25, 530],
  [30, 630], [35, 740], [40, 850], [45, 980], [50, 1080], [60, 1240],
  [70, 1430], [80, 1640], [90, 1830], [100, 2010], [120, 2310],
  [140, 2750], [160, 3190], [180, 3630], [200, 3960], [220, 4400],
  [240, 4730], [260, 5170], [280, 5500], [300, 5830], [340, 6380],
  [380, 7040], [420, 7590], [460, 8140], [500, 8690], [540, 9240],
  [600, 10120]
]);

const MAJOR_URBAN_FARE_TABLES = {
  // 2023-04-01 鉄道駅バリアフリー料金10円込
  OSAKA_METRO: sameTier([[3, 190], [7, 240], [13, 290], [19, 340], [30, 390]]),
  // 2019-10-01
  KYOTO_SUBWAY: sameTier([[3, 220], [7, 260], [11, 290], [15, 330], [22, 360]]),
  // 2019-10-01（現行表）
  KOBE_SUBWAY: sameTier([[3, 210], [7, 240], [10, 280], [13, 310], [16, 350], [19, 380], [23, 410], [27, 440], [35, 470]]),
  // 2019-10-01
  NAGOYA_SUBWAY: sameTier([[3, 210], [7, 240], [11, 270], [15, 310], [25, 340]]),
  // 2019-10-01
  FUKUOKA_SUBWAY: sameTier([[3, 210], [7, 260], [11, 300], [15, 340], [19, 360], [25, 380]]),
  // 2019-10-01
  SAPPORO_SUBWAY: sameTier([[3, 210], [7, 250], [11, 290], [15, 330], [19, 360], [25, 380]]),
  // 2019-10-01
  SENDAI_SUBWAY: sameTier([[3, 210], [6, 250], [9, 310], [12, 340], [18, 370]]),
  // 近鉄 2023-04-01改定
  KINTETSU: sameTier([
    [3, 180], [6, 240], [10, 300], [14, 360], [18, 430], [22, 490],
    [26, 530], [30, 590], [35, 680], [40, 760], [45, 830], [50, 910],
    [55, 1000], [60, 1070], [65, 1140], [70, 1210], [75, 1290], [80, 1370],
    [85, 1450], [90, 1530], [95, 1600], [100, 1670], [110, 1740], [120, 1880],
    [130, 2040], [140, 2170], [150, 2310], [160, 2430], [170, 2560], [180, 2710],
    [190, 2860], [200, 3000], [210, 3130], [220, 3280], [230, 3410], [240, 3560],
    [250, 3690]
  ]),
  // 阪急 2023-04-01 鉄道駅バリアフリー料金10円込
  HANKYU: sameTier([
    [4, 170], [9, 200], [14, 240], [19, 280], [26, 290], [33, 330],
    [42, 390], [51, 410], [60, 480], [70, 540], [76, 640]
  ]),
  // 阪神 2023-04-01 鉄道駅バリアフリー料金10円込
  HANSHIN: sameTier([
    [4, 160], [8, 200], [13, 250], [18, 280], [24, 300], [30, 320], [34, 330]
  ]),
  // 京阪 2025-10-01改定
  KEIHAN: sameTier([
    [3, 180], [7, 240], [12, 320], [17, 360], [22, 400], [28, 420],
    [34, 440], [40, 460], [46, 480], [52, 490], [60, 500]
  ]),
  // 南海 2023-10-01改定
  NANKAI: sameTier([
    [3, 180], [7, 240], [11, 290], [15, 370], [19, 420], [23, 490],
    [27, 540], [31, 610], [35, 650], [39, 690], [44, 740], [49, 790],
    [54, 850], [59, 880], [64, 930], [69, 970], [74, 1010], [80, 1060],
    [86, 1090], [92, 1140], [98, 1190], [104, 1230], [110, 1280], [116, 1320],
    [122, 1360], [128, 1400]
  ]),
  // 名鉄 2024-03-16改定
  MEITETSU: sameTier([
    [3, 180], [4, 210], [7, 250], [8, 270], [12, 330], [16, 400],
    [20, 460], [24, 510], [28, 570], [32, 630], [36, 690], [40, 750],
    [44, 830], [48, 900], [52, 980], [56, 1050], [60, 1120], [64, 1190],
    [68, 1270], [72, 1320], [76, 1380], [80, 1430], [85, 1500], [90, 1550],
    [95, 1610], [100, 1670], [110, 1760], [120, 1860], [130, 1950], [143, 2050]
  ]),
  // 西鉄 2026-04-01改定
  NISHITETSU: sameTier([
    [3, 180], [6, 240], [9, 300], [13, 360], [17, 420], [21, 480],
    [26, 540], [31, 600], [36, 660], [41, 720], [46, 780], [51, 840],
    [56, 900], [61, 960], [66, 1020], [71, 1080], [75, 1140]
  ]),
  // ゆいレール 2025-02改定
  OKINAWA_MONORAIL: sameTier([[3, 250], [6, 290], [9, 320], [13, 360], [20, 390]]),
  // 広島電鉄 2025-02-01 全線240円均一
  HIROSHIMA_TRAM: sameTier([[40, 240]])
};

const NATIONWIDE_FARE_META = {
  JR_CENTRAL: { fareUpdatedAt: "2024-04-01", barrierFreeIncluded: false, fareSource: "JR東海 幹線運賃表(2019-10-01) ※名古屋地区BF+10円(2024-04-01)・地方交通線は概算" },
  JR_WEST: { fareUpdatedAt: "2025-04-01", barrierFreeIncluded: true, fareSource: "JR西日本 2025-04-01 京阪神拡大電車特定区間(BF込)＋幹線" },
  JR_KYUSHU: { fareUpdatedAt: "2025-04-01", barrierFreeIncluded: false, fareSource: "JR九州 2025-04-01 幹線運賃改定" },
  JR_HOKKAIDO: { fareUpdatedAt: "2025-04-01", barrierFreeIncluded: false, fareSource: "JR北海道 2025-04-01 幹線運賃改定" },
  JR_SHIKOKU: { fareUpdatedAt: "2023-05-20", barrierFreeIncluded: false, fareSource: "JR四国 2023-05-20 幹線運賃改定" },
  OSAKA_METRO: { fareUpdatedAt: "2025-01-19", barrierFreeIncluded: true, fareSource: "Osaka Metro 2023-04-01(BF10円込)＋2025-01-19 夢洲加算" },
  KYOTO_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "京都市営地下鉄 2019-10-01" },
  KOBE_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "神戸市営地下鉄 2019-10-01" },
  NAGOYA_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "名古屋市営地下鉄 2019-10-01" },
  FUKUOKA_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "福岡市地下鉄 2019-10-01" },
  SAPPORO_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "札幌市営地下鉄 2019-10-01" },
  SENDAI_SUBWAY: { fareUpdatedAt: "2019-10-01", barrierFreeIncluded: false, fareSource: "仙台市地下鉄 2019-10-01" },
  KINTETSU: { fareUpdatedAt: "2023-04-01", barrierFreeIncluded: false, fareSource: "近畿日本鉄道 2023-04-01 運賃改定" },
  HANKYU: { fareUpdatedAt: "2023-04-01", barrierFreeIncluded: true, fareSource: "阪急電鉄 2023-04-01 バリアフリー料金10円込" },
  HANSHIN: { fareUpdatedAt: "2023-04-01", barrierFreeIncluded: true, fareSource: "阪神電気鉄道 2023-04-01 バリアフリー料金10円込" },
  KEIHAN: { fareUpdatedAt: "2025-10-01", barrierFreeIncluded: true, fareSource: "京阪電気鉄道 2025-10-01 運賃改定" },
  NANKAI: { fareUpdatedAt: "2023-10-01", barrierFreeIncluded: false, fareSource: "南海電気鉄道 2023-10-01 運賃改定" },
  MEITETSU: { fareUpdatedAt: "2024-03-16", barrierFreeIncluded: false, fareSource: "名古屋鉄道 2024-03-16 運賃改定" },
  NISHITETSU: { fareUpdatedAt: "2026-04-01", barrierFreeIncluded: false, fareSource: "西日本鉄道 2026-04-01 運賃改定" },
  OKINAWA_MONORAIL: { fareUpdatedAt: "2025-02-01", barrierFreeIncluded: false, fareSource: "沖縄都市モノレール 2025-02 運賃改定" },
  HIROSHIMA_TRAM: { fareUpdatedAt: "2025-02-01", barrierFreeIncluded: false, fareSource: "広島電鉄 2025-02-01 全線240円均一" }
};

// 地方私鉄・第三セクター・路面電車・ケーブルカー標準概算テーブル
const STANDARD_LOCAL_RAIL_FARE = sameTier([
  [3, 180], [6, 230], [10, 290], [15, 360], [20, 440],
  [30, 580], [45, 790], [65, 1080], [90, 1420], [130, 1880]
]);

const STANDARD_TRAM_FARE = sameTier([
  [3, 180], [8, 220], [20, 270]
]);

const STANDARD_CABLE_FARE = sameTier([
  [2, 500], [6, 800]
]);

module.exports = {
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
};
