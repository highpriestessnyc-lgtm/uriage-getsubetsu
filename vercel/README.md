# 売上月別入力（Vercel同期版）— 九州建物管理サービス

携帯で入力した内容が、そのままPCでも見られる **サーバー保存・同期版** です。
データは Vercel のデータベースに保存され、端末ごとに初回だけPINでログインします。

- 画面・機能は GitHub Pages 静的版と同じ（A4横の台帳シート、集計＋7部門、廃棄＝一般廃棄物9枚＋ゴミ袋・ステッカー4枚、定期清掃11枚、リフォームチェック、二重請求チェック、赤字現場、印刷）
- 写真はページごとに添付でき、サーバーに保存されるので別の端末でも見られます
- **写真の自動読み取り（OCR）はこの版にはありません**（写真を見ながら手入力）。読み取りが必要なときはClaudeアプリ版を使ってください
- 初期データ：令和8年10月分（売上合計 ¥52,470,786・検算済み）＋ リフォーム台帳の転記下書き110件（5〜8月、要確認のまま未反映）

## デプロイ手順（シンディの作業）

所要時間の目安：10分ほど。すべて Vercel の画面（ダッシュボード）での作業です。

### 1. プロジェクトを作る
1. https://vercel.com にログイン → **Add New → Project**
2. このフォルダ（`uriage-vercel`）を GitHub リポジトリに上げて Import するのが簡単です
   - 新規リポジトリ `uriage-vercel` を作成 → このフォルダの中身を push → Vercel で Import
   - Framework Preset は **Other** のままでOK（ビルド設定は不要）

### 2. データベースを作る（どちらか1つ）
プロジェクト画面の **Storage** タブ → **Create Database**：
- **おすすめ：Upstash for Redis（Vercel KV）** を選んで作成（Free枠でOK）
- または **Neon（Vercel Postgres）** でも動きます
- 作成すると接続情報（KV_REST_API_URL / KV_REST_API_TOKEN、または POSTGRES_URL）が環境変数に自動で入ります

### 3. PINを設定する
プロジェクトの **Settings → Environment Variables** に追加：
- 名前：`APP_PIN` ／ 値：**好きな数字のPIN（0000以外）** ／ 環境：Production
- ※未設定だと仮PIN「0000」で誰でも開けてしまいます。必ず設定してください

### 4. デプロイする
- GitHub連携なら push した時点で自動デプロイされます
- 画面に表示されたURL（例：`https://uriage-vercel-xxxx.vercel.app`）を開き、PINでログインできれば完了
- 初回アクセス時に初期データ（10月分＋転記下書き）が自動で入ります

### 5. 携帯に入れる
- 携帯のブラウザでURLを開く → PINログイン → ブラウザのメニューから「ホーム画面に追加」
- 以後はアプリのように開けます。入力は自動でサーバーに保存され、PCでも同じ内容が見られます

## うまくいかないとき
- ログイン後に「保存に失敗しました」と出る → Storage（手順2）が作られているか、プロジェクトに接続（Connect）されているか確認
- データが初期化されない → 環境変数を足したあとは **Redeploy** が必要です（Deployments → … → Redeploy）

## 開発者向けメモ
- ローカル確認：`npm run dev`（http://localhost:3100、保存先は /tmp のローカルフォールバック）
- 検証：`npm run verify`（10月合計 ¥52,470,786・転記下書き110件・API往復・写真APIを自動チェック）
- 構成：`index.html`（画面）／`api/`（Vercel Functions：login・state・photo・init）／`lib/calc.js`（集計と二重請求チェック）／`lib/seed-state.js`（初期データ）／`seed/reform-seed.json`（転記下書きの元データ）
- 保存先の優先順位：Vercel KV → Vercel Postgres → ローカルフォールバック（開発専用）
