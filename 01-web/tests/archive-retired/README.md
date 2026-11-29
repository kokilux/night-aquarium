# 退役したブラウザE2E（履歴資料）

ここに置いた `.e2e.cjs` は、現在と異なるUI・固定の旧配布物・外部ZIPを前提とする参考資料です。コードは保管しますが、`npm test`・CI・`package.json` のスクリプトからは実行しません。過去の実行記録を現行の動作保証へ読み替えないでください。

## 退役理由

| ファイル群 | 理由 |
| --- | --- |
| `exhibits` / `spots-ocean` / `tank-placement` | 旧 `current` 大水槽と展示区画タブを前提。現行の独立した14展示室とは異なり、単にセレクターを貼り戻すことはできません。 |
| `feeding-material` / `size-journey` | 廃止された `toggle-tank-tools`、旧配置、旧サイズ比較UI等に依存。現在の給餌・モーダル操作とは異なります。 |
| `web-2.8` | 当時の種数・分類・モデルとUIを固定したリリース固有の試験。 |
| `upgrade*` / `cross-origin*` | 旧 `night-aquarium-v8`〜`v16` の固定キャッシュ名と別途用意する `OLD_ROOT` のZIPに依存。現在のスコープ・内容リビジョン付きキャッシュを待つ試験ではありません。 |

## 現在の代替

- **保存スキーマの移行・別オリジンJSON移行・オフライン**：`tests/current/supported-migration.test.mjs`、`supported-upgrade.e2e.cjs`。静的な合成fixtureと実際の現行デモ／通常成果物を使い、UID・名前・サイズ・時刻・配置・保管・未読処理・元データ・取り消しを確認。外部ZIPは不要です。
- **PWA更新・複数スコープの分離**：`service-worker.test.mjs` / `service-worker.e2e.cjs`。別アプリのキャッシュを維持し、同じアプリバージョンでも内容更新を検出します。
- **旧個体の保管・同定の境界**：`archive-migration.test.mjs`、`care-transfer.test.mjs`、`import-collections.test.mjs`。
- **展示・検索・番号・給餌・探索ジオラマ**：`npm run test:e2e:all` の現在対応する13試験、`test:webgl`。古いファイル名の一部は残っていますが、現行UIと描画で再実行します。
- **保存UIと復旧**：`test:release`、Chromium/WebKitの `test:portable`。WebKit試験は意図的にWebGLを拒否し、実機GPUの合格にはしません。
- **任意の開発バックアップ**：認証を使う `test:backup` とサーバー単体試験。実際の `preview-data/` を使いません。

現行の対応範囲とコマンドは [セーブ互換性](../../docs/SAVE_COMPATIBILITY.md)、[開発ガイド](../../README.md)、[検証案内](../../VERIFICATION.md) を参照してください。

当時のHTML実装自体を再試験する必要がある場合は、対象を明示して隔離試験を別途用意してください。ここにある旧セレクターやキャッシュ名を現在のCIへ無条件で戻したり、実プレイヤーのセーブをfixtureに使ったりしないでください。
