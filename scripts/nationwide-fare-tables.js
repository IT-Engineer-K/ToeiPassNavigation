/**
 * 全国 JR6社・主要都市鉄道・地方私鉄標準概算 運賃テーブル定義 (nationwide-fare-tables.js)
 */

// JR東日本 2026-03-14 改定: 幹線一本化表 (地方交通線・大都市近郊区間最短特例・加算運賃は Phase 2 で補正予定)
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

const JR_HONSHU_TRUNK = [
  { maxKm: 3, ic: 150, ticket: 150 },
  { maxKm: 6, ic: 190, ticket: 190 },
  { maxKm: 10, ic: 200, ticket: 200 },
  { maxKm: 15, ic: 240, ticket: 240 },
  { maxKm: 20, ic: 330, ticket: 330 },
  { maxKm: 25, ic: 420, ticket: 420 },
  { maxKm: 30, ic: 510, ticket: 510 },
  { maxKm: 35, ic: 590, ticket: 590 },
  { maxKm: 40, ic: 680, ticket: 680 },
  { maxKm: 45, ic: 770, ticket: 770 },
  { maxKm: 50, ic: 860, ticket: 860 },
  { maxKm: 60, ic: 990, ticket: 990 },
  { maxKm: 70, ic: 1170, ticket: 1170 },
  { maxKm: 80, ic: 1340, ticket: 1340 },
  { maxKm: 90, ic: 1520, ticket: 1520 },
  { maxKm: 100, ic: 1690, ticket: 1690 },
  { maxKm: 120, ic: 1980, ticket: 1980 },
  { maxKm: 140, ic: 2310, ticket: 2310 },
  { maxKm: 160, ic: 2640, ticket: 2640 },
  { maxKm: 180, ic: 3080, ticket: 3080 },
  { maxKm: 200, ic: 3410, ticket: 3410 },
  { maxKm: 260, ic: 4510, ticket: 4510 },
  { maxKm: 300, ic: 5170, ticket: 5170 },
  { maxKm: 340, ic: 5720, ticket: 5720 },
  { maxKm: 400, ic: 6600, ticket: 6600 },
  { maxKm: 500, ic: 8250, ticket: 8250 },
  { maxKm: 600, ic: 9680, ticket: 9680 },
  { maxKm: 800, ic: 11330, ticket: 11330 },
  { maxKm: 1000, ic: 12980, ticket: 12980 }
];

// JR九州 2025-04-01 改定表 (幹線 1〜400km; 401km以上・地方交通線・特定/加算運賃は Phase 2 で調査予定)
const JR_KYUSHU_TABLE = [
  { maxKm: 3, ic: 200, ticket: 200 },
  { maxKm: 6, ic: 240, ticket: 240 },
  { maxKm: 10, ic: 270, ticket: 270 },
  { maxKm: 15, ic: 340, ticket: 340 },
  { maxKm: 20, ic: 450, ticket: 450 },
  { maxKm: 25, ic: 560, ticket: 560 },
  { maxKm: 30, ic: 660, ticket: 660 },
  { maxKm: 35, ic: 760, ticket: 760 },
  { maxKm: 40, ic: 870, ticket: 870 },
  { maxKm: 45, ic: 990, ticket: 990 },
  { maxKm: 50, ic: 1090, ticket: 1090 },
  { maxKm: 60, ic: 1300, ticket: 1300 },
  { maxKm: 70, ic: 1510, ticket: 1510 },
  { maxKm: 80, ic: 1730, ticket: 1730 },
  { maxKm: 90, ic: 1930, ticket: 1930 },
  { maxKm: 100, ic: 2130, ticket: 2130 },
  { maxKm: 120, ic: 2420, ticket: 2420 },
  { maxKm: 140, ic: 2860, ticket: 2860 },
  { maxKm: 160, ic: 3300, ticket: 3300 },
  { maxKm: 180, ic: 3740, ticket: 3740 },
  { maxKm: 200, ic: 4180, ticket: 4180 },
  { maxKm: 220, ic: 4510, ticket: 4510 },
  { maxKm: 240, ic: 4950, ticket: 4950 },
  { maxKm: 260, ic: 5390, ticket: 5390 },
  { maxKm: 280, ic: 5830, ticket: 5830 },
  { maxKm: 300, ic: 6270, ticket: 6270 },
  { maxKm: 320, ic: 6600, ticket: 6600 },
  { maxKm: 340, ic: 6820, ticket: 6820 },
  { maxKm: 360, ic: 7150, ticket: 7150 },
  { maxKm: 380, ic: 7480, ticket: 7480 },
  { maxKm: 400, ic: 7700, ticket: 7700 }
];

// JR北海道 2025-04-01 改定表 (幹線 1〜520km; 521km以上・地方交通線・新千歳空港加算20円等は Phase 2 で調査予定)
const JR_HOKKAIDO_TABLE = [
  { maxKm: 3, ic: 210, ticket: 210 },
  { maxKm: 6, ic: 270, ticket: 270 },
  { maxKm: 10, ic: 310, ticket: 310 },
  { maxKm: 15, ic: 360, ticket: 360 },
  { maxKm: 20, ic: 470, ticket: 470 },
  { maxKm: 25, ic: 580, ticket: 580 },
  { maxKm: 30, ic: 680, ticket: 680 },
  { maxKm: 35, ic: 800, ticket: 800 },
  { maxKm: 40, ic: 920, ticket: 920 },
  { maxKm: 45, ic: 1040, ticket: 1040 },
  { maxKm: 50, ic: 1210, ticket: 1210 },
  { maxKm: 60, ic: 1380, ticket: 1380 },
  { maxKm: 70, ic: 1590, ticket: 1590 },
  { maxKm: 80, ic: 1800, ticket: 1800 },
  { maxKm: 90, ic: 2020, ticket: 2020 },
  { maxKm: 100, ic: 2240, ticket: 2240 },
  { maxKm: 120, ic: 2530, ticket: 2530 },
  { maxKm: 140, ic: 3080, ticket: 3080 },
  { maxKm: 160, ic: 3520, ticket: 3520 },
  { maxKm: 180, ic: 3960, ticket: 3960 },
  { maxKm: 200, ic: 4400, ticket: 4400 },
  { maxKm: 220, ic: 4840, ticket: 4840 },
  { maxKm: 240, ic: 5170, ticket: 5170 },
  { maxKm: 260, ic: 5610, ticket: 5610 },
  { maxKm: 280, ic: 5940, ticket: 5940 },
  { maxKm: 300, ic: 6270, ticket: 6270 },
  { maxKm: 320, ic: 6600, ticket: 6600 },
  { maxKm: 340, ic: 6820, ticket: 6820 },
  { maxKm: 360, ic: 7150, ticket: 7150 },
  { maxKm: 380, ic: 7480, ticket: 7480 },
  { maxKm: 400, ic: 7700, ticket: 7700 },
  { maxKm: 420, ic: 8030, ticket: 8030 },
  { maxKm: 440, ic: 8250, ticket: 8250 },
  { maxKm: 460, ic: 8580, ticket: 8580 },
  { maxKm: 480, ic: 8800, ticket: 8800 },
  { maxKm: 500, ic: 9130, ticket: 9130 },
  { maxKm: 520, ic: 9460, ticket: 9460 }
];

const JR_SHIKOKU_TABLE = [
  { maxKm: 3, ic: 190, ticket: 190 },
  { maxKm: 6, ic: 220, ticket: 220 },
  { maxKm: 10, ic: 240, ticket: 240 },
  { maxKm: 15, ic: 290, ticket: 290 },
  { maxKm: 20, ic: 410, ticket: 410 },
  { maxKm: 25, ic: 510, ticket: 510 },
  { maxKm: 30, ic: 610, ticket: 610 },
  { maxKm: 40, ic: 800, ticket: 800 },
  { maxKm: 50, ic: 1010, ticket: 1010 },
  { maxKm: 60, ic: 1200, ticket: 1200 },
  { maxKm: 80, ic: 1580, ticket: 1580 },
  { maxKm: 100, ic: 1960, ticket: 1960 },
  { maxKm: 140, ic: 2660, ticket: 2660 },
  { maxKm: 200, ic: 3850, ticket: 3850 },
  { maxKm: 300, ic: 5720, ticket: 5720 }
];

const MAJOR_URBAN_FARE_TABLES = {
  OSAKA_METRO: [
    { maxKm: 3, ic: 190, ticket: 190 },
    { maxKm: 7, ic: 240, ticket: 240 },
    { maxKm: 13, ic: 290, ticket: 290 },
    { maxKm: 19, ic: 340, ticket: 340 },
    { maxKm: 30, ic: 390, ticket: 390 }
  ],
  KYOTO_SUBWAY: [
    { maxKm: 3, ic: 220, ticket: 220 },
    { maxKm: 7, ic: 260, ticket: 260 },
    { maxKm: 11, ic: 290, ticket: 290 },
    { maxKm: 15, ic: 330, ticket: 330 },
    { maxKm: 20, ic: 360, ticket: 360 }
  ],
  KOBE_SUBWAY: [
    { maxKm: 3, ic: 210, ticket: 210 },
    { maxKm: 7, ic: 250, ticket: 250 },
    { maxKm: 11, ic: 290, ticket: 290 },
    { maxKm: 15, ic: 340, ticket: 340 },
    { maxKm: 20, ic: 380, ticket: 380 },
    { maxKm: 28, ic: 410, ticket: 410 }
  ],
  NAGOYA_SUBWAY: [
    { maxKm: 3, ic: 210, ticket: 210 },
    { maxKm: 7, ic: 240, ticket: 240 },
    { maxKm: 11, ic: 270, ticket: 270 },
    { maxKm: 15, ic: 310, ticket: 310 },
    { maxKm: 25, ic: 340, ticket: 340 }
  ],
  FUKUOKA_SUBWAY: [
    { maxKm: 3, ic: 210, ticket: 210 },
    { maxKm: 7, ic: 260, ticket: 260 },
    { maxKm: 11, ic: 300, ticket: 300 },
    { maxKm: 15, ic: 340, ticket: 340 },
    { maxKm: 20, ic: 380, ticket: 380 }
  ],
  SAPPORO_SUBWAY: [
    { maxKm: 3, ic: 210, ticket: 210 },
    { maxKm: 7, ic: 250, ticket: 250 },
    { maxKm: 11, ic: 290, ticket: 290 },
    { maxKm: 15, ic: 330, ticket: 330 },
    { maxKm: 20, ic: 380, ticket: 380 }
  ],
  SENDAI_SUBWAY: [
    { maxKm: 3, ic: 210, ticket: 210 },
    { maxKm: 6, ic: 250, ticket: 250 },
    { maxKm: 9, ic: 300, ticket: 300 },
    { maxKm: 13, ic: 340, ticket: 340 },
    { maxKm: 18, ic: 370, ticket: 370 }
  ],
  KINTETSU: [
    { maxKm: 3, ic: 180, ticket: 180 },
    { maxKm: 6, ic: 240, ticket: 240 },
    { maxKm: 10, ic: 290, ticket: 290 },
    { maxKm: 15, ic: 350, ticket: 350 },
    { maxKm: 20, ic: 420, ticket: 420 },
    { maxKm: 25, ic: 490, ticket: 490 },
    { maxKm: 35, ic: 620, ticket: 620 },
    { maxKm: 50, ic: 820, ticket: 820 },
    { maxKm: 80, ic: 1260, ticket: 1260 },
    { maxKm: 120, ic: 1790, ticket: 1790 },
    { maxKm: 200, ic: 2560, ticket: 2560 }
  ],
  HANKYU: [
    { maxKm: 4, ic: 170, ticket: 170 },
    { maxKm: 8, ic: 210, ticket: 210 },
    { maxKm: 12, ic: 240, ticket: 240 },
    { maxKm: 18, ic: 290, ticket: 290 },
    { maxKm: 24, ic: 330, ticket: 330 },
    { maxKm: 32, ic: 380, ticket: 380 },
    { maxKm: 45, ic: 480, ticket: 480 },
    { maxKm: 60, ic: 550, ticket: 550 }
  ],
  HANSHIN: [
    { maxKm: 4, ic: 160, ticket: 160 },
    { maxKm: 8, ic: 200, ticket: 200 },
    { maxKm: 12, ic: 250, ticket: 250 },
    { maxKm: 18, ic: 290, ticket: 290 },
    { maxKm: 25, ic: 310, ticket: 310 },
    { maxKm: 35, ic: 330, ticket: 330 }
  ],
  KEIHAN: [
    { maxKm: 3, ic: 170, ticket: 170 },
    { maxKm: 7, ic: 220, ticket: 220 },
    { maxKm: 12, ic: 290, ticket: 290 },
    { maxKm: 17, ic: 330, ticket: 330 },
    { maxKm: 24, ic: 380, ticket: 380 },
    { maxKm: 32, ic: 420, ticket: 420 },
    { maxKm: 45, ic: 460, ticket: 460 },
    { maxKm: 60, ic: 510, ticket: 510 }
  ],
  NANKAI: [
    { maxKm: 3, ic: 180, ticket: 180 },
    { maxKm: 6, ic: 230, ticket: 230 },
    { maxKm: 10, ic: 280, ticket: 280 },
    { maxKm: 15, ic: 350, ticket: 350 },
    { maxKm: 20, ic: 420, ticket: 420 },
    { maxKm: 25, ic: 490, ticket: 490 },
    { maxKm: 35, ic: 610, ticket: 610 },
    { maxKm: 50, ic: 790, ticket: 790 },
    { maxKm: 75, ic: 970, ticket: 970 }
  ],
  MEITETSU: [
    { maxKm: 4, ic: 180, ticket: 180 },
    { maxKm: 7, ic: 240, ticket: 240 },
    { maxKm: 10, ic: 310, ticket: 310 },
    { maxKm: 15, ic: 360, ticket: 360 },
    { maxKm: 20, ic: 420, ticket: 420 },
    { maxKm: 25, ic: 520, ticket: 520 },
    { maxKm: 32, ic: 620, ticket: 620 },
    { maxKm: 40, ic: 750, ticket: 750 },
    { maxKm: 55, ic: 950, ticket: 950 },
    { maxKm: 75, ic: 1230, ticket: 1230 },
    { maxKm: 100, ic: 1520, ticket: 1520 }
  ],
  NISHITETSU: [
    { maxKm: 3, ic: 170, ticket: 170 },
    { maxKm: 6, ic: 220, ticket: 220 },
    { maxKm: 10, ic: 260, ticket: 260 },
    { maxKm: 15, ic: 310, ticket: 310 },
    { maxKm: 22, ic: 380, ticket: 380 },
    { maxKm: 30, ic: 460, ticket: 460 },
    { maxKm: 45, ic: 600, ticket: 600 },
    { maxKm: 65, ic: 810, ticket: 810 },
    { maxKm: 85, ic: 1050, ticket: 1050 }
  ],
  OKINAWA_MONORAIL: [
    { maxKm: 3, ic: 230, ticket: 230 },
    { maxKm: 5, ic: 270, ticket: 270 },
    { maxKm: 7, ic: 300, ticket: 300 },
    { maxKm: 11, ic: 340, ticket: 340 },
    { maxKm: 15, ic: 370, ticket: 370 },
    { maxKm: 20, ic: 390, ticket: 390 }
  ],
  HIROSHIMA_TRAM: [
    { maxKm: 6, ic: 240, ticket: 240 },
    { maxKm: 20, ic: 270, ticket: 270 }
  ]
};

// 地方私鉄・第三セクター・路面電車・ケーブルカー標準概算テーブル
const STANDARD_LOCAL_RAIL_FARE = [
  { maxKm: 3, ic: 180, ticket: 180 },
  { maxKm: 6, ic: 230, ticket: 230 },
  { maxKm: 10, ic: 290, ticket: 290 },
  { maxKm: 15, ic: 360, ticket: 360 },
  { maxKm: 20, ic: 440, ticket: 440 },
  { maxKm: 30, ic: 580, ticket: 580 },
  { maxKm: 45, ic: 790, ticket: 790 },
  { maxKm: 65, ic: 1080, ticket: 1080 },
  { maxKm: 90, ic: 1420, ticket: 1420 },
  { maxKm: 130, ic: 1880, ticket: 1880 }
];

const STANDARD_TRAM_FARE = [
  { maxKm: 3, ic: 180, ticket: 180 },
  { maxKm: 8, ic: 220, ticket: 220 },
  { maxKm: 20, ic: 270, ticket: 270 }
];

const STANDARD_CABLE_FARE = [
  { maxKm: 2, ic: 500, ticket: 500 },
  { maxKm: 6, ic: 800, ticket: 800 }
];

module.exports = {
  JR_EAST_EXTENDED,
  JR_HONSHU_TRUNK,
  JR_KYUSHU_TABLE,
  JR_HOKKAIDO_TABLE,
  JR_SHIKOKU_TABLE,
  MAJOR_URBAN_FARE_TABLES,
  STANDARD_LOCAL_RAIL_FARE,
  STANDARD_TRAM_FARE,
  STANDARD_CABLE_FARE
};
