# GitHub Pages：デモの配信

Pagesは引き続き**デモ用 `dist/`** を配信します。通常版の `app-dist/` を既存デモURLへ置き換える設定ではありません。通常版は別成果物です。

リポジトリは `kokilux/night-aquarium`、標準URLは **https://kokilux.github.io/night-aquarium/** です。ソースpush・PRマージ・デプロイ完了は別の状態なので、最新の公開状況はGitHubのActionsと `github-pages` 環境で確認します。初期設定時のAPI応答や件数は [履歴資料](docs/archive/GITHUB_PAGES_initial_setup.md) に残しています。

## ワークフロー

`.github/workflows/pages.yml` の動作は次のとおりです。

- `main` 向けPRは検証・ビルドのみ。PRから公開しません。
- `main` の関連ファイルへのpush、またはmain上の手動実行で、検証成功後に配信します。別ブランチからの手動実行は公開しません。
- ルート `.nvmrc` のNode **22.22.3**、lockfileと `npm ci` を使用します。
- 単体 → ESLint → バランス → Pagesビルド → `test:pages` → `test:pwa` → `test:webgl` → `test:backup` を実行。GPU試験を同じジョブ内で同時起動しません。
- 失敗時はログ・ブラウザ情報・終了時画面を7日間の診断artifactとして保存します。診断ファイルをPages成果物へ含めません。
- `pages: write` / `id-token: write` は公開ジョブだけに付与。PRのビルドには公開権限を付けません。ActionsはコミットSHAに固定しています。
- アップロード先は許可リストから作った **`01-web/dist/` だけ**です。リポジトリ全体や `01-web/` 全体を公開しません。

通常版・対応ゲームプレイ・Chromium/WebKit保存UI・合成セーブの移行も、別の `release-check.yml` でPR検証します。詳しくは [検証案内](VERIFICATION.md) へ。

## 公開ファイルと保存の境界

`tools/package-pages.mjs` は13ファイルの固定許可リストを使います。プレイHTML2つ、ギャラリー、Service Worker、manifest、アイコン2つ、公開の種別・お世話資料とライセンスです。必要ファイルがない場合やシンボリックリンクを含む場合は失敗します。

実セーブ、`preview-data/`、認証情報、`.env`、ソース、node_modules、テスト診断、Flutterは公開しません。許可リストを変更する場合はテストと公開対象もレビューしてください。

- **Pagesにはワークスペース保存APIはありません。** 閲覧者自身のブラウザ保存と手動JSONを使います。全閲覧者の共有セーブやクラウド同期ではありません。
- PWAは配布プロファイル・配信スコープ・公開ファイルの内容リビジョンでキャッシュを分離。公開ファイルだけを扱い、保存API・認証付きリクエストをキャッシュしません。
- 同一オリジンの別パスのアプリや通常版、その旧キャッシュを削除しません。スコープ文字列は区切りをエンコードし、`/a/:nested/` のような子パスが親の名前空間と衝突することも防ぎます。変更前の生URLによる名前は旧キャッシュとして残し、現行の名前空間の同じスコープだけを更新します。
- 初回オンライン読み込み後のオフライン起動に対応します。内容更新を取得するにはオンラインで開き直してください。**保存を直す目的でサイトデータ削除や初期化をしないでください。**

## 移行・3D表示

プレビューとPagesのオリジンが異なれば保存は自動移行しません。旧画面でJSONを書き出し、新しい画面でファイル選択・内容確認後に移します。移行前後のJSONは両方保管し、公開リポジトリへ追加しないでください。通常版へのデモ移行は非対応です。[現行の互換性](docs/SAVE_COMPATIBILITY.md)を参照してください。

Pagesへ移すだけでユーザー環境のGPU無効が直るわけではありません。「設定 → 3D表示 → 診断を見る」で切り分けます。LinuxのソフトウェアWebGLでの成功は実機GPUでの成功の証明ではありません。

## 設定・ローカルでの再現

初めて公開を有効にする場合は、管理者が **Settings → Pages → Source: GitHub Actions** とActionsの許可設定を確認します。設定操作や認証にパスワード・トークンを会話へ貼る必要はありません。すでに有効なら、mainの `Web Pages` のbuild/deploy結果と公開URLを確認します。

Nodeをルートの `.nvmrc` に合わせてから `01-web/` で実行します。

```sh
npm ci
npm test
npm run lint
npm run build:pages
npx playwright install chromium
npm run test:pages
npm run test:pwa
npm run test:webgl
npm run test:backup
```

試験は自分で一時サーバー・合成データを用意します。`test:pages` は `/night-aquarium/` の相対パス、実際のWebGL2ピクセル、保存・書き出し、オフライン、非公開ファイルの404を確認。`test:pwa` は2つのデモの独立性、同じアプリ版の内容更新、通常版・旧キャッシュの維持、API非キャッシュを検証します。実プレビューやプレイヤーの保存を試験入力にしません。
