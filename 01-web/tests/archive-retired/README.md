# 退役したブラウザE2E（2026-11-29退役）

ここに置いた `.e2e.cjs` は、**現行ソースでは正常に完走できない**ことを確認したうえで、参考資料として保管しているブラウザ試験です。`npm test`・CI・`package.json` のどのスクリプトからも実行されません。

## 退役理由（ファイル別）

| ファイル群 | 理由 |
| --- | --- |
| `exhibits` / `spots-ocean` / `tank-placement` | 旧「展示室つきの大水槽（current）＋展示区画タブ（冷たい海／暖かい海／大型／レビュー）」構成を前提とします。展示区画（`[data-action=exhibit-section]`）は 2.21 の再設計で廃止され、`[data-room=current]`・`[data-room=estuary]` の部屋カードも存在しません。セレクターだけの問題ではなく、試験の前提UIが消滅しています。 |
| `feeding-material.e2e.cjs` | `REDESIGN_227_REVIEW.md` が「現行の自動移行後は成立しません」と明記していた旧配置前提の餌試験。`[data-action=toggle-tank-tools]`（2.29で廃止）にも依存します。 |
| `web-2.8.e2e.cjs` | 2.8世代の試験。`[data-action=dex-size]`、200体表示、`sp_060` など現行図鑑（296種・番号維持）と一致しない前提です。 |
| `size-journey.e2e.cjs` | `[data-action=toggle-tank-tools]`（削除済み）と `[data-action=size-compare-mode]`（現行は `open-size-compare` モーダル）に依存します。 |
| `upgrade*.e2e.cjs` / `cross-origin*.e2e.cjs` | 当時の生成物の Service Worker キャッシュ名（`night-aquarium-v8`〜`v16`）を直接待ち合わせるリリース固定試験です。現行の `sw.js` は `npm run build` が `sw.template.js` と package.json のバージョンから生成するため（`night-aquarium-v<バージョン>` 形式）、キャッシュ待ち自体が成立しません。加えて旧プロジェクトZIP（`OLD_ROOT`）が別途必要でした。 |

## 代わりに現行で何が検証されているか

- 旧セーブの自動移行・同定・保管：`tests/current/archive-migration.test.mjs`、`care-transfer.test.mjs`、`preview-backup.test.mjs`（Node単体、`npm test` で常時実行）。
- 単体HTMLのオフライン起動・保存・表示ページ：`tests/current/pages.e2e.cjs`（CI）、`habitats-214.e2e.cjs`、`aquarium-218.e2e.cjs`（`npm run test:e2e`、要Chromium）。
- 図鑑・検索・番号・分類・2.29の10種：`expansion-*.test.mjs`、`redesign-*.test.mjs`（`npm test`）。
- バックアップの競合・復元・破損保護：`preview-backup.e2e.cjs`（`npm run test:backup`、要Chromium）、`webgl-renderer.test.mjs`（Node単体）。

## 復活が必要な場合

ブラウザを用意し、現行セレクターと待機条件に書き換えたうえで、対象バージョンの検証を新規にやり直してください。過去のセレクターをそのまま貼り戻しても完走しません。Service Worker のキャッシュ名は `night-aquarium-v<package.jsonのversion>` 由来になるよう変更済みです（`sw.js` 参照）。
