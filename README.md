# よるの水族館 — night-aquarium

**Web 2.29.0 / 296種（動物282・環境14）/ 14展示室 / schema 3**。静かな探索・お世話・収集を楽しむブラウザ作品です。300種への拡張は未完です。

このリポジトリは **Web専用** です。Flutter・ネイティブアプリ・署名鍵・実プレイヤーのセーブは含めません。

## 開発を始める

リポジトリのルートから実行します。Nodeは [`.nvmrc`](.nvmrc) の **22.22.3** に合わせます（nvmを使わない場合も同じ版を導入）。

```sh
nvm install
nvm use
cd 01-web
npm ci
npm test
npm run build:release
npm run start:release
```

通常版を `http://localhost:3001/` で確認できます。ログイン・クラウド保存はなく、閲覧者の端末内保存と手動JSON移行です。

- **通常版**：`app-dist/` に別ビルド。既存デモのキー・短縮タイマーを読み込み／自動変換しません。
- **デモ／Pages**：`npm run build:pages` → `dist/`。Pagesワークフローは引き続きデモを配信し、通常版へ置き換えません。ソースのpushとデプロイ完了は別です。
- 開発用 `npm start` の保存APIは既定で無効です。任意の認証付きワークスペースバックアップは製品のクラウド機能ではありません。

詳細は [Webの利用・開発ガイド](01-web/README.md)、[セーブ互換性](01-web/docs/SAVE_COMPATIBILITY.md)、[検証範囲](01-web/VERIFICATION.md)、[開発用バックアップ](01-web/docs/PREVIEW_BACKUP.md) を参照してください。Android/iPhone実機・ストア提出は未完です。
