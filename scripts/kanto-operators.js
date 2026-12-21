/**
 * 首都圏全駅化対応 事業者マスタ・運賃テーブル定義 (kanto-operators.js)
 *
 * 既存13事業者（data.js互換）＋首都圏主要鉄軌道事業者・徒歩連絡を定義します。
 * 2026年12月時点の公式普通旅客運賃表（IC1円単位 / きっぷ10円単位・バリアフリー料金・改定日メタデータ）に基づきます。
 */

function icWithCeil10(rows) {
  return rows.map(([maxKm, ic]) => ({
    maxKm,
    ic,
    ticket: Math.ceil(ic / 10) * 10
  }));
}

function flatTable(rows) {
  return rows.map(([maxKm, fare]) => ({ maxKm, ic: fare, ticket: fare }));
}

const KANTO_OPERATORS = {
  TOEI: {
    id: "TOEI",
    name: "都営地下鉄・舎人・都電",
    isFreeWithToeiPass: true,
    badgeColor: "#16a34a",
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "東京都交通局 2019-10-01改定",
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "東京都交通局 都営バス210円均一",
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
    fareUpdatedAt: "2026-03-14",
    barrierFreeIncluded: true,
    fareSource: "東京メトロ 2023-03-18(BF10円込)＋2026-03-14 綾瀬〜北千住特定運賃改定",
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
    fareUpdatedAt: "2026-03-14",
    barrierFreeIncluded: true,
    fareSource: "JR東日本 2026-03-14 運賃改定（電車特定区間廃止・幹線一本化＋地方交通線区分）",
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
    fareUpdatedAt: "2023-10-01",
    barrierFreeIncluded: false,
    fareSource: "京王電鉄 2023-10-01 運賃改定",
    fareTable: icWithCeil10([
      [4, 140], [6, 160], [9, 188], [12, 209], [15, 230],
      [19, 273], [24, 314], [30, 356], [37, 388], [44, 409], [52, 430]
    ]),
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
    fareUpdatedAt: "2024-03-16",
    barrierFreeIncluded: false,
    fareSource: "京王バス 都内均一220円",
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
    fareUpdatedAt: "2026-03-14",
    barrierFreeIncluded: true,
    fareSource: "西武鉄道 2026-03-14 運賃改定（鉄道駅バリアフリー料金込）",
    fareTable: icWithCeil10([
      [4, 169], [8, 207], [12, 245], [16, 284], [20, 323],
      [24, 362], [28, 402], [32, 442], [36, 483], [40, 521],
      [44, 557], [48, 592], [52, 627], [56, 657], [60, 683],
      [64, 709], [68, 735], [72, 758], [76, 781], [81, 800]
    ]),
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
    fareUpdatedAt: "2023-03-18",
    barrierFreeIncluded: true,
    fareSource: "東武鉄道 2023-03-18 鉄道駅バリアフリー料金10円込",
    fareTable: icWithCeil10([
      [4, 157], [7, 178], [10, 209], [15, 261], [20, 324],
      [25, 377], [30, 429], [35, 481], [40, 534], [45, 607],
      [50, 670], [60, 743], [70, 827], [80, 912], [90, 995],
      [100, 1089], [120, 1225], [140, 1393], [178, 1581]
    ]),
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
    fareUpdatedAt: "2023-03-18",
    barrierFreeIncluded: false,
    fareSource: "東急電鉄 2023-03-18 運賃改定",
    fareTable: icWithCeil10([
      [3, 140], [7, 180], [11, 227], [15, 250], [20, 288],
      [25, 309], [30, 347], [35, 381], [40, 430], [45, 469],
      [50, 500], [58, 531]
    ]),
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
    fareUpdatedAt: "2023-03-18",
    barrierFreeIncluded: true,
    fareSource: "小田急電鉄 2023-03-18 鉄道駅バリアフリー料金10円込",
    fareTable: icWithCeil10([
      [3, 136], [6, 167], [9, 199], [13, 230], [17, 261],
      [21, 293], [25, 324], [29, 356], [33, 387], [37, 429],
      [41, 472], [46, 513], [51, 555], [56, 607], [61, 649],
      [66, 692], [71, 743], [76, 796], [81, 848], [90, 901]
    ]),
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
    fareUpdatedAt: "2023-10-01",
    barrierFreeIncluded: false,
    fareSource: "京急電鉄 2023-10-01 運賃改定",
    fareTable: icWithCeil10([
      [3, 150], [6, 180], [10, 228], [15, 277], [20, 313],
      [25, 347], [30, 403], [35, 455], [40, 510], [45, 566],
      [50, 620], [55, 667], [60, 710], [67, 740]
    ]),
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
    fareUpdatedAt: "2024-03-16",
    barrierFreeIncluded: true,
    fareSource: "京成電鉄 2024-03-16 鉄道駅バリアフリー料金10円込",
    fareTable: icWithCeil10([
      [3, 146], [5, 167], [10, 199], [15, 272], [20, 335],
      [25, 387], [30, 450], [35, 502], [40, 555], [45, 618],
      [50, 681], [55, 743], [60, 796], [65, 859], [70, 912]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "ゆりかもめ 2019-10-01改定",
    fareTable: icWithCeil10([
      [2, 189], [5, 251], [8, 325], [16, 388]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "東京臨海高速鉄道 2019-10-01改定",
    fareTable: icWithCeil10([
      [3, 210], [6, 272], [9, 335], [15, 398]
    ]),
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
    fareUpdatedAt: "2026-03-14",
    barrierFreeIncluded: false,
    fareSource: "首都圏新都市鉄道（つくばエクスプレス）2026-03-14 運賃改定",
    fareTable: icWithCeil10([
      [3, 180], [5, 230], [7, 271], [9, 320], [11, 362],
      [13, 412], [15, 454], [18, 513], [21, 574], [24, 626],
      [27, 688], [30, 741], [33, 800], [36, 853], [39, 913],
      [42, 966], [45, 1018], [48, 1070], [51, 1123], [54, 1175],
      [57, 1227], [60, 1280]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "多摩都市モノレール 2019-10-01改定",
    fareTable: icWithCeil10([
      [3, 214], [5, 265], [7, 316], [10, 367], [18, 408]
    ]),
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
    fareUpdatedAt: "2023-03-18",
    barrierFreeIncluded: true,
    fareSource: "相模鉄道 2023-03-18 鉄道駅バリアフリー料金10円込",
    fareTable: icWithCeil10([
      [3, 157], [7, 188], [11, 209], [15, 241], [19, 272], [23, 293], [30, 324]
    ]),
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
    fareUpdatedAt: "2022-10-01",
    barrierFreeIncluded: false,
    fareSource: "北総鉄道 2022-10-01 運賃改定（値下げ）",
    fareTable: icWithCeil10([
      [3, 188], [5, 279], [7, 330], [9, 379], [11, 427],
      [14, 475], [17, 547], [20, 617], [23, 669], [26, 720],
      [29, 768], [35, 811]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "東葉高速鉄道 2019-10-01改定",
    fareTable: icWithCeil10([
      [3, 210], [5, 293], [7, 367], [9, 440], [11, 513], [14, 576], [20, 639]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "埼玉高速鉄道 2019-10-01改定",
    fareTable: flatTable([
      [3, 210], [5, 270], [7, 310], [9, 350], [11, 400], [13, 440], [16, 480]
    ]),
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
    fareUpdatedAt: "2023-03-18",
    barrierFreeIncluded: true,
    fareSource: "横浜高速鉄道 2023-03-18 鉄道駅バリアフリー料金10円込",
    fareTable: icWithCeil10([
      [3, 193], [6, 224]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "横浜市交通局 2019-10-01改定",
    fareTable: icWithCeil10([
      [3, 210], [7, 242], [11, 272], [15, 304], [19, 335],
      [23, 367], [27, 398], [31, 430], [35, 462], [39, 492],
      [43, 524], [47, 555]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "江ノ島電鉄 2019-10-01改定",
    fareTable: flatTable([
      [2, 200], [4, 220], [7, 260], [12, 310]
    ]),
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
    fareUpdatedAt: "2026-03-14",
    barrierFreeIncluded: false,
    fareSource: "湘南モノレール 2026-03-14 運賃改定",
    fareTable: flatTable([
      [2, 220], [3, 240], [4, 260], [5, 290], [6, 320], [10, 340]
    ]),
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
    fareUpdatedAt: "2024-03-16",
    barrierFreeIncluded: false,
    fareSource: "東京モノレール 2024-03-16 運賃改定",
    fareTable: icWithCeil10([
      [1.5, 177], [4.5, 229], [7.5, 317], [10.5, 388], [13.5, 458], [22, 519]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "埼玉新都市交通 2019-10-01改定",
    fareTable: flatTable([
      [2, 180], [4, 210], [6, 240], [8, 270], [10, 310], [15, 340]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "横浜シーサイドライン 2019-10-01改定",
    fareTable: icWithCeil10([
      [2, 234], [5, 265], [8, 295], [13, 316]
    ]),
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
    fareUpdatedAt: "2019-10-01",
    barrierFreeIncluded: false,
    fareSource: "千葉都市モノレール 2019-10-01改定",
    fareTable: flatTable([
      [2, 210], [4, 240], [6, 290], [9, 340], [12, 390], [18, 440]
    ]),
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
    fareUpdatedAt: "2024-03-16",
    barrierFreeIncluded: false,
    fareSource: "芝山鉄道 2024-03-16 運賃改定",
    fareTable: flatTable([[5, 220]]),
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
    fareUpdatedAt: "2024-04-01",
    barrierFreeIncluded: false,
    fareSource: "流鉄 2024-04-01 運賃改定",
    fareTable: flatTable([
      [2, 140], [3, 150], [4, 190], [5, 200], [7, 220]
    ]),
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
    fareUpdatedAt: "2024-03-16",
    barrierFreeIncluded: false,
    fareSource: "舞浜リゾートライン 2024-03-16 運賃改定（300円均一）",
    fareTable: flatTable([[10, 300]]),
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
    fareUpdatedAt: "2026-06-13",
    barrierFreeIncluded: false,
    fareSource: "山万ユーカリが丘線 2026-06-13 運賃改定（260円均一）",
    fareTable: flatTable([[10, 260]]),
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
    fareUpdatedAt: "2022-10-01",
    barrierFreeIncluded: false,
    fareSource: "箱根登山鉄道 2022-10-01 運賃改定",
    fareTable: flatTable([
      [3, 160], [6, 240], [10, 360], [14, 530], [18, 770]
    ]),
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
