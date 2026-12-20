/**
 * 全国 JR6社・主要都市鉄道・地方私鉄標準概算 運賃テーブル定義 (nationwide-fare-tables.js)
 */

const JR_EAST_EXTENDED = [
  { maxKm: 3, ic: 146, ticket: 150 },
  { maxKm: 6, ic: 167, ticket: 170 },
  { maxKm: 10, ic: 178, ticket: 180 },
  { maxKm: 15, ic: 209, ticket: 210 },
  { maxKm: 20, ic: 274, ticket: 280 },
  { maxKm: 25, ic: 359, ticket: 360 },
  { maxKm: 30, ic: 418, ticket: 420 },
  { maxKm: 35, ic: 492, ticket: 500 },
  { maxKm: 45, ic: 571, ticket: 580 },
  { maxKm: 60, ic: 658, ticket: 660 },
  { maxKm: 80, ic: 990, ticket: 990 },
  { maxKm: 100, ic: 1342, ticket: 1350 },
  { maxKm: 140, ic: 1694, ticket: 1700 },
  { maxKm: 200, ic: 2310, ticket: 2310 },
  { maxKm: 260, ic: 4070, ticket: 4070 },
  { maxKm: 300, ic: 4840, ticket: 4840 },
  { maxKm: 340, ic: 5610, ticket: 5610 },
  { maxKm: 400, ic: 6600, ticket: 6600 },
  { maxKm: 500, ic: 8250, ticket: 8250 },
  { maxKm: 600, ic: 9680, ticket: 9680 },
  { maxKm: 700, ic: 10560, ticket: 10560 },
  { maxKm: 800, ic: 11330, ticket: 11330 },
  { maxKm: 1000, ic: 12980, ticket: 12980 },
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

const JR_KYUSHU_TABLE = [
  { maxKm: 3, ic: 170, ticket: 170 },
  { maxKm: 6, ic: 220, ticket: 220 },
  { maxKm: 10, ic: 230, ticket: 230 },
  { maxKm: 15, ic: 280, ticket: 280 },
  { maxKm: 20, ic: 380, ticket: 380 },
  { maxKm: 25, ic: 480, ticket: 480 },
  { maxKm: 30, ic: 580, ticket: 580 },
  { maxKm: 35, ic: 660, ticket: 660 },
  { maxKm: 40, ic: 760, ticket: 760 },
  { maxKm: 45, ic: 860, ticket: 860 },
  { maxKm: 50, ic: 950, ticket: 950 },
  { maxKm: 60, ic: 1130, ticket: 1130 },
  { maxKm: 70, ic: 1310, ticket: 1310 },
  { maxKm: 80, ic: 1500, ticket: 1500 },
  { maxKm: 100, ic: 1850, ticket: 1850 },
  { maxKm: 140, ic: 2530, ticket: 2530 },
  { maxKm: 200, ic: 3740, ticket: 3740 },
  { maxKm: 260, ic: 4840, ticket: 4840 },
  { maxKm: 320, ic: 5940, ticket: 5940 },
  { maxKm: 400, ic: 7480, ticket: 7480 }
];

const JR_HOKKAIDO_TABLE = [
  { maxKm: 3, ic: 200, ticket: 200 },
  { maxKm: 6, ic: 230, ticket: 230 },
  { maxKm: 10, ic: 250, ticket: 250 },
  { maxKm: 15, ic: 300, ticket: 300 },
  { maxKm: 20, ic: 440, ticket: 440 },
  { maxKm: 25, ic: 540, ticket: 540 },
  { maxKm: 30, ic: 640, ticket: 640 },
  { maxKm: 35, ic: 750, ticket: 750 },
  { maxKm: 40, ic: 840, ticket: 840 },
  { maxKm: 45, ic: 970, ticket: 970 },
  { maxKm: 50, ic: 1070, ticket: 1070 },
  { maxKm: 60, ic: 1290, ticket: 1290 },
  { maxKm: 80, ic: 1650, ticket: 1650 },
  { maxKm: 100, ic: 2100, ticket: 2100 },
  { maxKm: 140, ic: 2860, ticket: 2860 },
  { maxKm: 200, ic: 4070, ticket: 4070 },
  { maxKm: 280, ic: 5720, ticket: 5720 },
  { maxKm: 360, ic: 7150, ticket: 7150 },
  { maxKm: 520, ic: 9790, ticket: 9790 }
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
