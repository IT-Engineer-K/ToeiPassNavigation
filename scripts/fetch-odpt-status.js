/**
 * ODPT 運行情報スナップショット取得スクリプト (fetch-odpt-status.js)
 *
 * 環境変数:
 *   ODPT_ACCESS_TOKEN - 公共交通オープンデータセンター (ODPT) のアクセストークン
 *
 * 役割:
 *   Toei / TokyoMetro の odpt:TrainInformation を取得し、
 *   api/v1/odpt-status.json に保存します（トークンは一切出力・保存しません）。
 *   トークン未設定時は既存のキャッシュを保持するか、未設定状態の JSON を出力して正常終了します。
 */

const fs = require("fs");
const path = require("path");

const rootDir = path.join(__dirname, "..");
const outPath = path.join(rootDir, "api", "v1", "odpt-status.json");

const OPERATORS = [
  { key: "TOEI", odptOperator: "odpt.Operator:Toei", name: "都営交通" },
  { key: "METRO", odptOperator: "odpt.Operator:TokyoMetro", name: "東京メトロ" }
];

const ODPT_ATTRIBUTION = {
  source: "公共交通オープンデータセンター (ODPT)",
  providerUrl: "https://www.odpt.org/",
  notice:
    "本運行情報は公共交通オープンデータセンター（ODPT）のオープンデータを基に生成しています。記載内容の正確性・最新性・完全性は保証されません。運行情報について鉄道事業者等へ直接お問い合わせにならないでください。"
};

function redact(text, token) {
  if (!text) return text;
  let s = String(text);
  if (token) s = s.split(token).join("***REDACTED***");
  return s.replace(/(acl:consumerKey=)[^&\s"']+/g, "$1***REDACTED***");
}

function writeOutput(payload) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");
}

async function fetchOperatorTrainInfo(odptOperator, token) {
  const url = new URL("https://api.odpt.org/api/v4/odpt:TrainInformation");
  url.searchParams.set("odpt:operator", odptOperator);
  url.searchParams.set("acl:consumerKey", token);

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "ToeiPassNavi-Firebase-Sync/1.0"
    },
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${odptOperator}`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) {
    throw new Error(`Unexpected response shape for ${odptOperator}`);
  }
  return data.map((item) => ({
    id: item["owl:sameAs"] || item["@id"] || null,
    railway: item["odpt:railway"] || null,
    operator: item["odpt:operator"] || odptOperator,
    status: item["odpt:trainInformationStatus"] || null,
    text: item["odpt:trainInformationText"] || null,
    dcDate: item["dc:date"] || null,
    timeOfOrigin: item["odpt:timeOfOrigin"] || null,
    validUntil: item["dct:valid"] || null
  }));
}

async function main() {
  const token = (process.env.ODPT_ACCESS_TOKEN || "").trim();
  if (!token) {
    if (fs.existsSync(outPath)) {
      try {
        const existing = JSON.parse(fs.readFileSync(outPath, "utf-8"));
        if (existing && existing.status === "ok") {
          if (existing.attribution && "dcDate" in existing) {
            console.log("ℹ️ ODPT_ACCESS_TOKEN 未設定のため既存の api/v1/odpt-status.json を保持します。");
            return;
          }
          writeOutput({
            ...existing,
            dcDate: existing.dcDate ?? null,
            attribution: existing.attribution || ODPT_ATTRIBUTION
          });
          console.log("ℹ️ 既存の api/v1/odpt-status.json に ODPT 出典・免責・dcDate を補完しました。");
          return;
        }
      } catch (_) {
        // JSON破損時は初期状態で再生成する
      }
    }
    writeOutput({
      status: "unconfigured",
      fetchedAt: null,
      dcDate: null,
      source: "odpt-v4",
      attribution: ODPT_ATTRIBUTION,
      operators: {},
      items: []
    });
    console.log("ℹ️ ODPT_ACCESS_TOKEN 未設定のため初期状態 (unconfigured) の api/v1/odpt-status.json を生成しました。");
    return;
  }

  const operatorsSummary = {};
  const allItems = [];
  let hasError = false;

  for (const op of OPERATORS) {
    try {
      const items = await fetchOperatorTrainInfo(op.odptOperator, token);
      operatorsSummary[op.key] = {
        name: op.name,
        status: "ok",
        count: items.length
      };
      allItems.push(...items);
    } catch (err) {
      hasError = true;
      const msg = redact(err && err.message ? err.message : String(err), token);
      console.error(`[警告] ${op.key} の運行情報取得に失敗しました: ${msg}`);
      operatorsSummary[op.key] = {
        name: op.name,
        status: "error",
        count: 0,
        error: msg
      };
    }
  }

  const dcDates = allItems.map((item) => item.dcDate).filter(Boolean).sort();
  const latestDcDate = dcDates.length > 0 ? dcDates[dcDates.length - 1] : null;

  writeOutput({
    status: hasError && allItems.length === 0 ? "error" : "ok",
    fetchedAt: new Date().toISOString(),
    dcDate: latestDcDate,
    source: "odpt-v4",
    attribution: ODPT_ATTRIBUTION,
    operators: operatorsSummary,
    items: allItems
  });

  console.log(`✅ ODPT 運行情報スナップショット更新完了: ${allItems.length} 件`);
}

main().catch((err) => {
  const token = (process.env.ODPT_ACCESS_TOKEN || "").trim();
  console.error("[エラー]", redact(err && err.message ? err.message : String(err), token));
  process.exit(1);
});
