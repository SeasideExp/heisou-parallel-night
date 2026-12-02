# AGENTS.md — PARALLEL NIGHT 開発ガイドライン

本ファイルは AI エージェントおよび開発者が **PARALLEL NIGHT — 複々線並走シミュレーション** を継続開発・保守するためのルールを定めます。

---

## 1. バージョン表記ルール

- **機能の追加、仕様変更、改修をした時**: バージョンの番号を1つ繰り上げる（例: `Ver.0.10` の次は `Ver.0.11`）。
- **軽微な修正に留まる時**: 番号を上げず、末尾にアルファベットを付ける（例: `Ver.0.11` の次は `Ver.0.11b`、その次は `Ver.0.11c`）。

### バージョン同期チェックリスト
バージョンを更新する際は、以下の3箇所を必ず同期させること：
1. `index.html`（`<title>` タグ）
2. `js/data.js`（`APP_VERSION` 定数）
3. `CHANGELOG.md`（先頭に該当バージョンの変更履歴を追記）

---

## 2. 実行環境・モジュール方針（重要）

- **ビルド不要・`file://` 直開き対応**: ローカルの `index.html` をブラウザで直接開いても、静的ホスティングでもそのまま動作すること。
- **ES Modules 禁止**: `type="module"`、`import`、`export` は使用しない（`file://` での CORS 制限を回避するため）。
- **スクリプト読み込み**: `index.html` 末尾で `<script defer src="js/..."></script>` により依存順に読み込む。
  1. `js/data.js`
  2. `js/bgm-engine.js`
  3. `js/bgm-124.js`
  4. `js/bgm-142.js`
  5. `js/sound.js`
  6. `js/ui.js`
  7. `js/sim.js`
  8. `js/renderer.js`
  9. `js/app.js`

---

## 3. ファイル・モジュール構成

| ファイル | 責務 |
| :--- | :--- |
| `index.html` | ゲーム画面・HUD・運転台・各種モーダル（タイトル / 操作説明 / ポーズ / リザルト）のマークアップ |
| `styles.css` | 全体のレイアウト・テーマカラー・運転台・HUD・アニメーションのスタイル定義 |
| `js/data.js` | バージョン定数 (`APP_VERSION`)、路線・駅定義 (`ROUTE`)、車両スペック (`TRAIN_SPEC`)、難易度設定 (`DIFF_CONFIG`)、軌道ジオメトリ関数、加減速物理モデル、夜景背景データ |
| `js/sound.js` | Web Audio API によるプロシージャル音響エンジン (`SoundEngine`)：走行音・ノイズ・ノッチ音・警報・ボーナス音・電子警笛 (`playLaunchHorn`) |
| `js/ui.js` | 運転台DOM更新 (`updateConsoleDOM`)、乗客コメント (`setPassengerVoice`)、バナー/スコアPOP、リザルトモーダル集計 (`populateResultModal`) |
| `js/sim.js` | ゲーム状態 (`game`)、信号現示計算 (`updateSignals`)、上級シナリオ事前検証 (`verifyExpertScenario`)、メインシミュレーション (`updateSimulation`)、ノッチ操作 (`setNotch`) |
| `js/renderer.js` | 夜間複々線3D前面展望描画 (`drawElevatedView`)、アナログ速度計 (`drawSpeedometer`)、リザルト相対距離グラフ (`drawTelemetryChart`)、Canvasリサイズ |
| `js/app.js` | ゲーム進行制御 (`startGame` / `pauseGame` / `resumeGame` / `returnToTitle`)、サウンド切替、各種イベントリスナー、キーボード入力、`requestAnimationFrame` メインループ |
| `assets/` | 運転士ポートレート画像 (`driver_normal.webp`, `driver_anxious.webp`, `driver_talk.webp`, `driver_parallel.webp`) |

---

## 4. 仕様上の注意事項

- **駅名について**: 作中の駅名（明吉駅・本澄白河駅・武迫駅）はすべて架空の名称である。`js/data.js` の `ROUTE` 付近にある `// 駅名は全て架空のものです` コメントを維持すること。コード内部の識別子（`A` / `B` / `C`）は互換性のためそのまま使用する。
- **隠蔽パラメータ**: 速度照査の内部許容マージンなど、プレイヤー向けの説明文やドキュメントに露出させない前提の仕様はコメントに留め、UIテキストや `CHANGELOG.md` 等へ記載しないこと。
