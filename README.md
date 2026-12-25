# ToeiPassNavigation

都営交通（都営地下鉄・日暮里・舎人ライナー・都電荒川線・都営バス）の無料乗車券（都営0円）に対応し、首都圏（1都6県：東京都・神奈川県・埼玉県・千葉県・茨城県・栃木県・群馬県）のJR・東京メトロ・私鉄・第三セクター・京王バスを含む50事業者・155路線・1,960駅・2,431区間から最安・最適ルートを検索できる Web / PWA 乗換案内アプリです（Android ネイティブ版「都営パスナビ」の Web 版）。

## 主な特徴

- **多様複数ルートの一覧比較・並び替え（最大8〜10件）**
  - **4基本モード（安・早・楽・標準）** に加え、パレート重み探索・中間路線ペナルティ探索による多様な中間ルート候補を自動取得して縦型一覧表示
  - **料金順 / 時間順 / 乗換順** のワンタップ並び替え、各候補の路線・乗換駅サマリ表示、行タップでの詳細タイムライン展開に対応
- **条件切り替え・検索機能**
  - **都営交通無料乗車券を適用** ON/OFF（都営地下鉄・都営バス・都電荒川線・日暮里・舎人ライナーを0円として計算）
  - **エレベーター余裕乗換** ON/OFF（乗換待ち目安を通常5分／余裕9分で加算し、各駅のバリアフリー情報を表示）
  - **都営バスを含める** ON/OFF
  - 出発・到着時刻指定（出発／到着モード切替・現在時刻セット）、駅名・かな・エリアでのオートコンプリート（首都圏主要駅優先）、出発・到着入れ替え、よく使う区間プリセット（6件）
  - 同一事業者の連続乗継における距離通算、途中駅リストの展開表示（関東主要路線は IC 運賃基準、一部路線は標準距離制の概算運賃、新幹線は乗車券のみで特急料金別、発着時刻・所要時間は標準目安）
- **維持費0円・サーバーレス設計**
  - ダイクストラ法ベースのルート探索と運賃計算（`router.js`）をブラウザ内で完結
  - 静的ホスティング（Firebase Hosting）および PWA（`manifest.json`）に対応

## 使い方

1. ブラウザで `index.html` を開くか、ローカルサーバーを起動します：
   ```bash
   npm start
   ```
2. 出発駅と到着駅を選択すると、料金順・時間順・乗換順で並び替え可能な複数ルート候補一覧が表示され、行をタップすると詳細タイムラインを確認できます。

## データの手動更新・検証

首都圏（1都6県）駅・路線データ（`transit-data.json` および `api/v1/*.json`）を再生成する場合は以下のスクリプトを実行します：

```bash
python scripts/generate-nationwide-seed.py
node scripts/build-nationwide-data.js
npm run build:api
```

※ 関東圏のみ（1,568駅）を再ビルドする場合は `node scripts/build-kanto-data.js`、簡易データ（`data.js` のみ）を検証する場合は `node scripts/update-data.js` を利用します。

## データ出典・ライセンス

- 国土交通省「国土数値情報（鉄道データ N02・行政区域データ N03）」を加工して作成（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）
- 公共交通オープンデータセンター（ODPT）API v4（都営交通・東京メトロ・ゆりかもめ・東京臨海高速鉄道・つくばエクスプレス・多摩都市モノレール）
- Wikidata（[CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.ja)）および Janome（Apache-2.0）：駅名の読み・多言語表記補完
- 各鉄道事業者の普通運賃（関東主要事業者は IC 運賃基準、一部路線は対キロ区間制概算）を基に算出しています。

## Firebase Hosting / 静的 JSON API

- 公開 URL: `https://toei-pass-navi.web.app`
- 静的 JSON エンドポイント（CORS 対応）:
  - `/api/v1/health.json`: API ステータス・データ件数・エンドポイント一覧
  - `/api/v1/transit-data.json`: 全路線・駅・運賃データ（ルート `/transit-data.json` と同一）
  - `/api/v1/operators.json` / `/api/v1/lines.json` / `/api/v1/stations.json`: 種別ごとの軽量データ
  - `/api/v1/odpt-status.json`: ODPT 運行情報スナップショット（`ODPT_ACCESS_TOKEN` 設定時に定期更新）
  - `/app-ads.txt`: Google AdMob 公開用認証ファイル（Android 版アプリとの紐付け用）
- デプロイ:
  ```bash
  npm run deploy
  ```

## 法的表記

- [プライバシーポリシー](./privacypolicy.html)
- [特定商取引法に基づく表記](./tokushoho.html)
