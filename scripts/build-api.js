/**
 * Firebase Hosting 静的 JSON API バンドル生成スクリプト (build-api.js)
 *
 * 使い方:
 *   node scripts/build-api.js
 *
 * 役割:
 *   transit-data.json を検証し、Firebase Hosting で配信する
 *   /api/v1/*.json エンドポイントを生成します。
 */

const fs = require("fs");
const path = require("path");

const rootDir = path.join(__dirname, "..");
const transitDataPath = path.join(rootDir, "transit-data.json");
const apiV1Dir = path.join(rootDir, "api", "v1");

if (!fs.existsSync(transitDataPath)) {
  console.error(`[エラー] transit-data.json が見つかりません: ${transitDataPath}`);
  process.exit(1);
}

const rawText = fs.readFileSync(transitDataPath, "utf-8");
const data = JSON.parse(rawText);

if (!data || typeof data !== "object" || !data.operators || !data.lines || !Array.isArray(data.stations) || !Array.isArray(data.edges)) {
  console.error("[エラー] transit-data.json のスキーマが不正です。");
  process.exit(1);
}

fs.mkdirSync(apiV1Dir, { recursive: true });

const counts = {
  operators: Object.keys(data.operators).length,
  lines: Object.keys(data.lines).length,
  stations: data.stations.length,
  edges: data.edges.length
};

const writeJson = (filename, payload) => {
  const outPath = path.join(apiV1Dir, filename);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");
  return outPath;
};

writeJson("health.json", {
  status: "ok",
  service: "toei-pass-navi-api",
  hosting: "firebase",
  baseUrl: "https://toei-pass-navi.web.app",
  updatedAt: data.updatedAt || new Date().toISOString(),
  counts,
  endpoints: {
    health: "/api/v1/health.json",
    transitData: "/api/v1/transit-data.json",
    operators: "/api/v1/operators.json",
    lines: "/api/v1/lines.json",
    stations: "/api/v1/stations.json",
    odptStatus: "/api/v1/odpt-status.json"
  }
});

fs.writeFileSync(path.join(apiV1Dir, "transit-data.json"), rawText.endsWith("\n") ? rawText : rawText + "\n", "utf-8");

writeJson("operators.json", {
  updatedAt: data.updatedAt || null,
  count: counts.operators,
  operators: data.operators
});

writeJson("lines.json", {
  updatedAt: data.updatedAt || null,
  count: counts.lines,
  lines: data.lines
});

writeJson("stations.json", {
  updatedAt: data.updatedAt || null,
  count: counts.stations,
  stations: data.stations
});

const odptStatusPath = path.join(apiV1Dir, "odpt-status.json");
if (!fs.existsSync(odptStatusPath)) {
  writeJson("odpt-status.json", {
    status: "unconfigured",
    fetchedAt: null,
    dcDate: null,
    source: "odpt-v4",
    attribution: {
      source: "公共交通オープンデータセンター (ODPT)",
      providerUrl: "https://www.odpt.org/",
      notice:
        "本運行情報は公共交通オープンデータセンター（ODPT）のオープンデータを基に生成しています。記載内容の正確性・最新性・完全性は保証されません。運行情報について鉄道事業者等へ直接お問い合わせにならないでください。"
    },
    operators: {},
    items: []
  });
}

console.log(`✅ API バンドル生成完了: operators=${counts.operators}, lines=${counts.lines}, stations=${counts.stations}, edges=${counts.edges}`);
