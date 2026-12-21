/**
 * 首都圏全駅化対応 事業者マスタ・運賃テーブル定義 (kanto-operators.js)
 *
 * 既存13事業者（data.js互換）＋首都圏主要鉄軌道事業者・徒歩連絡を定義します。
 * 運賃テーブルは各社公式普通運賃（対キロ区間制・概算）に基づきます。
 */

const KANTO_OPERATORS = {
  TOEI: {
    id: "TOEI",
    name: "都営地下鉄・舎人・都電",
    isFreeWithToeiPass: true,
    badgeColor: "#16a34a",
    names: {
      ja: "都営地下鉄・舎人・都電",
      en: "Toei Subway / Liner / Tram",
      "zh-Hans": "都营地铁·舍人线·都电",
      "zh-Hant": "都營地鐵·舍人線·都電",
      ko: "도에이 지하철·도네리·도덴"
    }
  },
  TOEI_BUS: {
    id: "TOEI_BUS",
    name: "都営バス",
    isFreeWithToeiPass: true,
    badgeColor: "#15803d",
    flatFare: 210,
    names: {
      ja: "都営バス",
      en: "Toei Bus",
      "zh-Hans": "都营巴士",
      "zh-Hant": "都營巴士",
      ko: "도에이 버스"
    }
  },
  METRO: {
    id: "METRO",
    name: "東京メトロ",
    isFreeWithToeiPass: false,
    badgeColor: "#0284c7",
    fareTable: [
      { maxKm: 6, ic: 178, ticket: 180 },
      { maxKm: 11, ic: 209, ticket: 210 },
      { maxKm: 19, ic: 252, ticket: 260 },
      { maxKm: 27, ic: 293, ticket: 300 },
      { maxKm: 40, ic: 324, ticket: 330 }
    ],
    names: {
      ja: "東京メトロ",
      en: "Tokyo Metro",
      "zh-Hans": "东京Metro",
      "zh-Hant": "東京Metro",
      ko: "도쿄 메트로"
    }
  },
  JR: {
    id: "JR",
    name: "JR東日本",
    isFreeWithToeiPass: false,
    badgeColor: "#166534",
    // 2026-03-14 改定: 幹線一本化表 (1〜200km; 201km以上・地方交通線・特定区間は nationwide-fare-tables.js / Phase 2 で管理)
    fareTable: [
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
      { maxKm: 200, ic: 3520, ticket: 3520 }
    ],
    names: {
      ja: "JR東日本",
      en: "JR East",
      "zh-Hans": "JR东日本",
      "zh-Hant": "JR東日本",
      ko: "JR 동일본"
    }
  },
  KEIO: {
    id: "KEIO",
    name: "京王電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#be185d",
    fareTable: [
      { maxKm: 4, ic: 140, ticket: 140 },
      { maxKm: 8, ic: 160, ticket: 160 },
      { maxKm: 12, ic: 190, ticket: 190 },
      { maxKm: 18, ic: 250, ticket: 250 },
      { maxKm: 24, ic: 290, ticket: 290 },
      { maxKm: 30, ic: 350, ticket: 350 },
      { maxKm: 45, ic: 400, ticket: 400 },
      { maxKm: 60, ic: 450, ticket: 450 }
    ],
    names: {
      ja: "京王電鉄",
      en: "Keio Line",
      "zh-Hans": "京王电铁",
      "zh-Hant": "京王電鐵",
      ko: "게이오 전철"
    }
  },
  KEIO_BUS: {
    id: "KEIO_BUS",
    name: "京王バス",
    isFreeWithToeiPass: false,
    badgeColor: "#9d174d",
    flatFare: 220,
    names: {
      ja: "京王バス",
      en: "Keio Bus",
      "zh-Hans": "京王巴士",
      "zh-Hant": "京王巴士",
      ko: "게이오 버스"
    }
  },
  SEIBU: {
    id: "SEIBU",
    name: "西武鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#0369a1",
    // 2026-03-14 改定表 (鉄道駅バリアフリー料金統合)
    fareTable: [
      { maxKm: 4, ic: 169, ticket: 170 },
      { maxKm: 8, ic: 207, ticket: 210 },
      { maxKm: 12, ic: 245, ticket: 250 },
      { maxKm: 16, ic: 284, ticket: 290 },
      { maxKm: 20, ic: 323, ticket: 330 },
      { maxKm: 24, ic: 362, ticket: 370 },
      { maxKm: 28, ic: 402, ticket: 410 },
      { maxKm: 32, ic: 442, ticket: 450 },
      { maxKm: 36, ic: 483, ticket: 490 },
      { maxKm: 40, ic: 521, ticket: 530 },
      { maxKm: 44, ic: 557, ticket: 560 },
      { maxKm: 48, ic: 592, ticket: 600 },
      { maxKm: 52, ic: 627, ticket: 630 },
      { maxKm: 56, ic: 657, ticket: 660 },
      { maxKm: 60, ic: 683, ticket: 690 },
      { maxKm: 64, ic: 709, ticket: 710 },
      { maxKm: 68, ic: 735, ticket: 740 },
      { maxKm: 72, ic: 758, ticket: 760 },
      { maxKm: 76, ic: 781, ticket: 790 },
      { maxKm: 81, ic: 800, ticket: 800 }
    ],
    names: {
      ja: "西武鉄道",
      en: "Seibu Railway",
      "zh-Hans": "西武铁道",
      "zh-Hant": "西武鐵道",
      ko: "세이부 철도"
    }
  },
  TOBU: {
    id: "TOBU",
    name: "東武鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#1e40af",
    fareTable: [
      { maxKm: 4, ic: 157, ticket: 160 },
      { maxKm: 7, ic: 178, ticket: 180 },
      { maxKm: 10, ic: 209, ticket: 210 },
      { maxKm: 15, ic: 261, ticket: 270 },
      { maxKm: 25, ic: 324, ticket: 330 },
      { maxKm: 40, ic: 482, ticket: 490 },
      { maxKm: 60, ic: 671, ticket: 680 },
      { maxKm: 90, ic: 912, ticket: 920 },
      { maxKm: 140, ic: 1226, ticket: 1230 }
    ],
    names: {
      ja: "東武鉄道",
      en: "Tobu Railway",
      "zh-Hans": "东武铁道",
      "zh-Hant": "東武鐵道",
      ko: "도부 철도"
    }
  },
  TOKYU: {
    id: "TOKYU",
    name: "東急電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#dc2626",
    fareTable: [
      { maxKm: 3, ic: 140, ticket: 140 },
      { maxKm: 7, ic: 170, ticket: 170 },
      { maxKm: 11, ic: 210, ticket: 210 },
      { maxKm: 15, ic: 230, ticket: 230 },
      { maxKm: 20, ic: 280, ticket: 280 },
      { maxKm: 30, ic: 310, ticket: 310 },
      { maxKm: 45, ic: 380, ticket: 380 }
    ],
    names: {
      ja: "東急電鉄",
      en: "Tokyu Railways",
      "zh-Hans": "东急电铁",
      "zh-Hant": "東急電鐵",
      ko: "도큐 전철"
    }
  },
  ODAKYU: {
    id: "ODAKYU",
    name: "小田急電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#2563eb",
    fareTable: [
      { maxKm: 3, ic: 140, ticket: 140 },
      { maxKm: 6, ic: 170, ticket: 170 },
      { maxKm: 9, ic: 200, ticket: 200 },
      { maxKm: 13, ic: 230, ticket: 230 },
      { maxKm: 17, ic: 260, ticket: 260 },
      { maxKm: 25, ic: 320, ticket: 320 },
      { maxKm: 40, ic: 430, ticket: 430 },
      { maxKm: 60, ic: 610, ticket: 610 },
      { maxKm: 90, ic: 910, ticket: 910 }
    ],
    names: {
      ja: "小田急電鉄",
      en: "Odakyu Line",
      "zh-Hans": "小田急电铁",
      "zh-Hant": "小田急電鐵",
      ko: "오다큐 전철"
    }
  },
  KEIKYU: {
    id: "KEIKYU",
    name: "京急電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#e11d48",
    fareTable: [
      { maxKm: 3, ic: 150, ticket: 150 },
      { maxKm: 6, ic: 170, ticket: 170 },
      { maxKm: 10, ic: 200, ticket: 200 },
      { maxKm: 15, ic: 250, ticket: 250 },
      { maxKm: 25, ic: 320, ticket: 320 },
      { maxKm: 40, ic: 430, ticket: 430 },
      { maxKm: 65, ic: 670, ticket: 670 }
    ],
    names: {
      ja: "京急電鉄",
      en: "Keikyu Line",
      "zh-Hans": "京急电铁",
      "zh-Hant": "京急電鐵",
      ko: "게이큐 전철"
    }
  },
  KEISEI: {
    id: "KEISEI",
    name: "京成電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#1d4ed8",
    fareTable: [
      { maxKm: 3, ic: 150, ticket: 150 },
      { maxKm: 5, ic: 170, ticket: 170 },
      { maxKm: 10, ic: 200, ticket: 200 },
      { maxKm: 15, ic: 270, ticket: 270 },
      { maxKm: 25, ic: 380, ticket: 380 },
      { maxKm: 40, ic: 540, ticket: 540 },
      { maxKm: 60, ic: 740, ticket: 740 },
      { maxKm: 80, ic: 860, ticket: 860 }
    ],
    names: {
      ja: "京成電鉄",
      en: "Keisei Line",
      "zh-Hans": "京成电铁",
      "zh-Hant": "京成電鐵",
      ko: "게이세이 전철"
    }
  },
  YURIKAMOME: {
    id: "YURIKAMOME",
    name: "ゆりかもめ",
    isFreeWithToeiPass: false,
    badgeColor: "#0891b2",
    fareTable: [
      { maxKm: 2, ic: 190, ticket: 190 },
      { maxKm: 5, ic: 260, ticket: 260 },
      { maxKm: 8, ic: 330, ticket: 330 },
      { maxKm: 16, ic: 390, ticket: 390 }
    ],
    names: {
      ja: "ゆりかもめ",
      en: "Yurikamome",
      "zh-Hans": "百合海鸥线",
      "zh-Hant": "百合海鷗線",
      ko: "유리카모메"
    }
  },
  TWR: {
    id: "TWR",
    name: "東京臨海高速鉄道（りんかい線）",
    isFreeWithToeiPass: false,
    badgeColor: "#0369a1",
    fareTable: [
      { maxKm: 3, ic: 210, ticket: 210 },
      { maxKm: 6, ic: 270, ticket: 270 },
      { maxKm: 10, ic: 330, ticket: 330 },
      { maxKm: 15, ic: 400, ticket: 400 }
    ],
    names: {
      ja: "りんかい線（東京臨海高速鉄道）",
      en: "Rinkai Line (TWR)",
      "zh-Hans": "临海线（东京临海高速铁道）",
      "zh-Hant": "臨海線（東京臨海高速鐵道）",
      ko: "린카이선(도쿄 임해고속철도)"
    }
  },
  MIR: {
    id: "MIR",
    name: "つくばエクスプレス",
    isFreeWithToeiPass: false,
    badgeColor: "#1d4ed8",
    // 2026-03-14 改定表
    fareTable: [
      { maxKm: 3, ic: 180, ticket: 180 },
      { maxKm: 5, ic: 230, ticket: 230 },
      { maxKm: 7, ic: 271, ticket: 280 },
      { maxKm: 9, ic: 320, ticket: 320 },
      { maxKm: 11, ic: 362, ticket: 370 },
      { maxKm: 13, ic: 412, ticket: 420 },
      { maxKm: 15, ic: 454, ticket: 460 },
      { maxKm: 18, ic: 513, ticket: 520 },
      { maxKm: 21, ic: 574, ticket: 580 },
      { maxKm: 24, ic: 626, ticket: 630 },
      { maxKm: 27, ic: 688, ticket: 690 },
      { maxKm: 30, ic: 741, ticket: 750 },
      { maxKm: 33, ic: 800, ticket: 800 },
      { maxKm: 36, ic: 853, ticket: 860 },
      { maxKm: 39, ic: 913, ticket: 920 },
      { maxKm: 42, ic: 966, ticket: 970 },
      { maxKm: 45, ic: 1018, ticket: 1020 },
      { maxKm: 48, ic: 1070, ticket: 1070 },
      { maxKm: 51, ic: 1123, ticket: 1130 },
      { maxKm: 54, ic: 1175, ticket: 1180 },
      { maxKm: 57, ic: 1227, ticket: 1230 },
      { maxKm: 59, ic: 1280, ticket: 1280 }
    ],
    names: {
      ja: "つくばエクスプレス",
      en: "Tsukuba Express",
      "zh-Hans": "筑波快线",
      "zh-Hant": "筑波快線",
      ko: "쓰쿠바 익스프레스"
    }
  },
  TAMA_MONORAIL: {
    id: "TAMA_MONORAIL",
    name: "多摩都市モノレール",
    isFreeWithToeiPass: false,
    badgeColor: "#ea580c",
    fareTable: [
      { maxKm: 2, ic: 110, ticket: 110 },
      { maxKm: 4, ic: 210, ticket: 210 },
      { maxKm: 6, ic: 270, ticket: 270 },
      { maxKm: 9, ic: 320, ticket: 320 },
      { maxKm: 12, ic: 370, ticket: 370 },
      { maxKm: 18, ic: 410, ticket: 410 }
    ],
    names: {
      ja: "多摩モノレール",
      en: "Tama Monorail",
      "zh-Hans": "多摩单轨电车",
      "zh-Hant": "多摩單軌電車",
      ko: "다마 모노레일"
    }
  },
  SOTETSU: {
    id: "SOTETSU",
    name: "相模鉄道（相鉄）",
    isFreeWithToeiPass: false,
    badgeColor: "#1e3a8a",
    fareTable: [
      { maxKm: 3, ic: 160, ticket: 160 },
      { maxKm: 6, ic: 180, ticket: 180 },
      { maxKm: 10, ic: 220, ticket: 220 },
      { maxKm: 14, ic: 260, ticket: 260 },
      { maxKm: 19, ic: 300, ticket: 300 },
      { maxKm: 30, ic: 340, ticket: 340 }
    ],
    names: {
      ja: "相模鉄道（相鉄）",
      en: "Sotetsu Line",
      "zh-Hans": "相模铁道（相铁）",
      "zh-Hant": "相模鐵道（相鐵）",
      ko: "사가미 철도(소테쓰)"
    }
  },
  HOKUSO: {
    id: "HOKUSO",
    name: "北総鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#0284c7",
    fareTable: [
      { maxKm: 3, ic: 210, ticket: 210 },
      { maxKm: 5, ic: 310, ticket: 310 },
      { maxKm: 8, ic: 390, ticket: 390 },
      { maxKm: 12, ic: 480, ticket: 480 },
      { maxKm: 16, ic: 570, ticket: 570 },
      { maxKm: 20, ic: 650, ticket: 650 },
      { maxKm: 25, ic: 730, ticket: 730 },
      { maxKm: 35, ic: 850, ticket: 850 }
    ],
    names: {
      ja: "北総鉄道",
      en: "Hokuso Railway",
      "zh-Hans": "北总铁道",
      "zh-Hant": "北總鐵道",
      ko: "호쿠소 철도"
    }
  },
  TOYO_RAPID: {
    id: "TOYO_RAPID",
    name: "東葉高速鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#16a34a",
    fareTable: [
      { maxKm: 3, ic: 210, ticket: 210 },
      { maxKm: 5, ic: 300, ticket: 300 },
      { maxKm: 7, ic: 390, ticket: 390 },
      { maxKm: 10, ic: 460, ticket: 460 },
      { maxKm: 13, ic: 530, ticket: 530 },
      { maxKm: 16, ic: 600, ticket: 600 },
      { maxKm: 20, ic: 640, ticket: 640 }
    ],
    names: {
      ja: "東葉高速鉄道",
      en: "Toyo Rapid Railway",
      "zh-Hans": "东叶高速铁道",
      "zh-Hant": "東葉高速鐵道",
      ko: "도요 고속철도"
    }
  },
  SAITAMA_RAILWAY: {
    id: "SAITAMA_RAILWAY",
    name: "埼玉高速鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#2563eb",
    fareTable: [
      { maxKm: 3, ic: 220, ticket: 220 },
      { maxKm: 6, ic: 290, ticket: 290 },
      { maxKm: 9, ic: 360, ticket: 360 },
      { maxKm: 12, ic: 430, ticket: 430 },
      { maxKm: 16, ic: 480, ticket: 480 }
    ],
    names: {
      ja: "埼玉高速鉄道",
      en: "Saitama Railway",
      "zh-Hans": "埼玉高速铁道",
      "zh-Hant": "埼玉高速鐵道",
      ko: "사이타마 고속철도"
    }
  },
  MINATOMIRAI: {
    id: "MINATOMIRAI",
    name: "横浜高速鉄道（みなとみらい線）",
    isFreeWithToeiPass: false,
    badgeColor: "#1d4ed8",
    fareTable: [
      { maxKm: 3, ic: 190, ticket: 190 },
      { maxKm: 6, ic: 220, ticket: 220 }
    ],
    names: {
      ja: "みなとみらい線（横浜高速鉄道）",
      en: "Minatomirai Line",
      "zh-Hans": "港未来线（横滨高速铁道）",
      "zh-Hant": "港未來線（橫濱高速鐵道）",
      ko: "미나토미라이선"
    }
  },
  YOKOHAMA_SUBWAY: {
    id: "YOKOHAMA_SUBWAY",
    name: "横浜市営地下鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#0284c7",
    fareTable: [
      { maxKm: 3, ic: 210, ticket: 210 },
      { maxKm: 7, ic: 250, ticket: 250 },
      { maxKm: 11, ic: 300, ticket: 300 },
      { maxKm: 15, ic: 340, ticket: 340 },
      { maxKm: 20, ic: 380, ticket: 380 },
      { maxKm: 30, ic: 430, ticket: 430 }
    ],
    names: {
      ja: "横浜市営地下鉄",
      en: "Yokohama Municipal Subway",
      "zh-Hans": "横滨市营地铁",
      "zh-Hant": "橫濱市營地鐵",
      ko: "요코하마 시영 지하철"
    }
  },
  ENODEN: {
    id: "ENODEN",
    name: "江ノ島電鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#15803d",
    fareTable: [
      { maxKm: 2, ic: 200, ticket: 200 },
      { maxKm: 4, ic: 220, ticket: 220 },
      { maxKm: 7, ic: 260, ticket: 260 },
      { maxKm: 12, ic: 310, ticket: 310 }
    ],
    names: {
      ja: "江ノ島電鉄",
      en: "Enoden (Enoshima Electric Railway)",
      "zh-Hans": "江之岛电铁",
      "zh-Hant": "江之島電鐵",
      ko: "에노시마 전철(에노덴)"
    }
  },
  SHONAN_MONORAIL: {
    id: "SHONAN_MONORAIL",
    name: "湘南モノレール",
    isFreeWithToeiPass: false,
    badgeColor: "#0369a1",
    fareTable: [
      { maxKm: 2, ic: 180, ticket: 180 },
      { maxKm: 4, ic: 230, ticket: 230 },
      { maxKm: 6, ic: 280, ticket: 280 },
      { maxKm: 10, ic: 320, ticket: 320 }
    ],
    names: {
      ja: "湘南モノレール",
      en: "Shonan Monorail",
      "zh-Hans": "湘南单轨电车",
      "zh-Hant": "湘南單軌電車",
      ko: "쇼난 모노레일"
    }
  },
  TOKYO_MONORAIL: {
    id: "TOKYO_MONORAIL",
    name: "東京モノレール",
    isFreeWithToeiPass: false,
    badgeColor: "#0f766e",
    fareTable: [
      { maxKm: 2, ic: 170, ticket: 170 },
      { maxKm: 5, ic: 210, ticket: 210 },
      { maxKm: 8, ic: 290, ticket: 290 },
      { maxKm: 11, ic: 340, ticket: 340 },
      { maxKm: 15, ic: 430, ticket: 430 },
      { maxKm: 22, ic: 500, ticket: 500 }
    ],
    names: {
      ja: "東京モノレール",
      en: "Tokyo Monorail",
      "zh-Hans": "东京单轨电车",
      "zh-Hant": "東京單軌電車",
      ko: "도쿄 모노레일"
    }
  },
  NEW_SHUTTLE: {
    id: "NEW_SHUTTLE",
    name: "埼玉新都市交通（ニューシャトル）",
    isFreeWithToeiPass: false,
    badgeColor: "#0d9488",
    fareTable: [
      { maxKm: 3, ic: 190, ticket: 190 },
      { maxKm: 6, ic: 240, ticket: 240 },
      { maxKm: 9, ic: 300, ticket: 300 },
      { maxKm: 15, ic: 370, ticket: 370 }
    ],
    names: {
      ja: "ニューシャトル（埼玉新都市交通）",
      en: "New Shuttle (Saitama)",
      "zh-Hans": "埼玉新都市交通",
      "zh-Hant": "埼玉新都市交通",
      ko: "뉴셔틀(사이타마 신도시교통)"
    }
  },
  SEASIDE_LINE: {
    id: "SEASIDE_LINE",
    name: "横浜シーサイドライン",
    isFreeWithToeiPass: false,
    badgeColor: "#0284c7",
    fareTable: [
      { maxKm: 2, ic: 240, ticket: 240 },
      { maxKm: 5, ic: 270, ticket: 270 },
      { maxKm: 8, ic: 300, ticket: 300 },
      { maxKm: 13, ic: 320, ticket: 320 }
    ],
    names: {
      ja: "横浜シーサイドライン",
      en: "Yokohama Seaside Line",
      "zh-Hans": "横滨海滨线",
      "zh-Hant": "橫濱海濱線",
      ko: "요코하마 시사이드라인"
    }
  },
  CHIBA_MONORAIL: {
    id: "CHIBA_MONORAIL",
    name: "千葉都市モノレール",
    isFreeWithToeiPass: false,
    badgeColor: "#0369a1",
    fareTable: [
      { maxKm: 2, ic: 210, ticket: 210 },
      { maxKm: 4, ic: 240, ticket: 240 },
      { maxKm: 6, ic: 290, ticket: 290 },
      { maxKm: 9, ic: 340, ticket: 340 },
      { maxKm: 12, ic: 390, ticket: 390 },
      { maxKm: 18, ic: 440, ticket: 440 }
    ],
    names: {
      ja: "千葉都市モノレール",
      en: "Chiba Urban Monorail",
      "zh-Hans": "千叶都市单轨电车",
      "zh-Hant": "千葉都市單軌電車",
      ko: "지바 도시 모노레일"
    }
  },
  SHIBAYAMA: {
    id: "SHIBAYAMA",
    name: "芝山鉄道",
    isFreeWithToeiPass: false,
    badgeColor: "#15803d",
    fareTable: [{ maxKm: 5, ic: 200, ticket: 200 }],
    names: {
      ja: "芝山鉄道",
      en: "Shibayama Railway",
      "zh-Hans": "芝山铁道",
      "zh-Hant": "芝山鐵道",
      ko: "시바야마 철도"
    }
  },
  RYUTETSU: {
    id: "RYUTETSU",
    name: "流鉄",
    isFreeWithToeiPass: false,
    badgeColor: "#ea580c",
    fareTable: [
      { maxKm: 2, ic: 130, ticket: 130 },
      { maxKm: 4, ic: 150, ticket: 150 },
      { maxKm: 7, ic: 190, ticket: 190 }
    ],
    names: {
      ja: "流鉄（流山線）",
      en: "Ryutetsu Nagareyama Line",
      "zh-Hans": "流铁流山线",
      "zh-Hant": "流鐵流山線",
      ko: "류테쓰 나가레야마선"
    }
  },
  DISNEY_RESORT: {
    id: "DISNEY_RESORT",
    name: "舞浜リゾートライン",
    isFreeWithToeiPass: false,
    badgeColor: "#db2777",
    fareTable: [{ maxKm: 10, ic: 300, ticket: 300 }],
    names: {
      ja: "ディズニーリゾートライン",
      en: "Disney Resort Line",
      "zh-Hans": "迪士尼度假区线",
      "zh-Hant": "迪士尼度假區線",
      ko: "디즈니 리조트 라인"
    }
  },
  YAMAMAN: {
    id: "YAMAMAN",
    name: "山万ユーカリが丘線",
    isFreeWithToeiPass: false,
    badgeColor: "#0891b2",
    fareTable: [{ maxKm: 10, ic: 200, ticket: 200 }],
    names: {
      ja: "山万ユーカリが丘線",
      en: "Yamaman Yukarigaoka Line",
      "zh-Hans": "山万尤加利丘线",
      "zh-Hant": "山萬尤加利丘線",
      ko: "야마만 유카리가오카선"
    }
  },
  HAKONE_TOZAN: {
    id: "HAKONE_TOZAN",
    name: "小田急箱根（箱根登山鉄道）",
    isFreeWithToeiPass: false,
    badgeColor: "#dc2626",
    fareTable: [
      { maxKm: 3, ic: 160, ticket: 160 },
      { maxKm: 6, ic: 240, ticket: 240 },
      { maxKm: 10, ic: 350, ticket: 350 },
      { maxKm: 18, ic: 460, ticket: 460 }
    ],
    names: {
      ja: "箱根登山鉄道（小田急箱根）",
      en: "Hakone Tozan Railway",
      "zh-Hans": "箱根登山铁道",
      "zh-Hant": "箱根登山鐵道",
      ko: "하코네 등산철도"
    }
  },
  TRANSFER_WALK: {
    id: "TRANSFER_WALK",
    name: "徒歩連絡",
    isFreeWithToeiPass: false,
    badgeColor: "#64748b",
    fareTable: [],
    names: {
      ja: "徒歩連絡",
      en: "Walking Transfer",
      "zh-Hans": "步行换乘",
      "zh-Hant": "步行轉乘",
      ko: "도보 환승"
    }
  }
};

module.exports = { KANTO_OPERATORS };
