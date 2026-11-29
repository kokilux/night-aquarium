# Supported save fixtures — synthetic data only

These small, hand-authored JSON files are **not player exports** and do not come from an external ZIP or a running preview. Names, UIDs, notes and records were invented for tests. Their fixed clock is `1700000000000` (milliseconds). Do not replace them with personal saves or regenerate them from the current engine: doing so could hide a migration regression.

| File | Source format | Deliberate coverage |
| --- | --- | --- |
| `normal-schema-1.json` | `schema_version: 1`, storage generation v3 | Generic old IDs become separately archived `legacy_…` IDs; original source retained; UID/name/size/growth; old `coast` timer; historical decoration coordinates; unread evolution record. |
| `normal-schema-2.json` | `schema_version: 2`, storage generation v4 | Known real identity plus ambiguous/retired IDs; absent care/sex defaults; `fresh` timer; original retained; old room and decoration scopes. |
| `normal-schema-3.json` | `schema_version: 3`, storage generation v5 | Known, archived and unknown identities; custom breeding tank, empty display pages/active page; inactive archived breeding timer; historical and current decorations; unread records. |

`cases.json` records the expected identity/room/destination mappings. `../supported-saves.mjs` shares the same explicit field assertions between Node and browser tests. All fixtures explicitly disable demo flags; demo data is **not** a supported normal-product migration.

Run Node invariants with `npm test`. For actual current-artifact UI/local-key/cross-origin/offline tests, build both distributions and run `npm run test:migration`; see [the current compatibility policy](../../../docs/SAVE_COMPATIBILITY.md). These tests exercise supported save schemas, not every historical HTML release or real-device storage implementation.
