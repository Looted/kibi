---
"@getkibi/cli": minor
"@getkibi/mcp": minor
---

<!-- release: new -->
**Record rules before writing code with durable planned symbol links.** `kb_record` (`code[].planned: true`) and `kb_upsert` (`implementedBy[].planned: true`) now write a durable `status: "pending"` symbol link when recording a requirement before its declaration exists; `kibi sync --refresh-symbol-coordinates` promotes it to `active` once the declaration is written, and `kibi check --staged` blocks commits while any planned symbol remains unresolved.

- Added optional `planned: true` on `kb_record` `code[]` and `kb_upsert` `implementedBy[]`, keeping `symbol` required and forwarding `planned` through the single `kb_upsert` payload <!-- test: packages/cli/tests/operations/durable-pending-symbol-link.test.ts::kb_record forwards code[].planned: true into implementedBy[].planned: true while keeping symbol required -->.
- When `planned: true` is set and the target file or declaration does not exist yet, `implementedBy` creates a durable `status: "pending"` symbol linked via `implements`, while omitting `planned: true` continues to refuse missing files and declarations <!-- test: packages/cli/tests/operations/durable-pending-symbol-link.test.ts::implementedBy with planned: true writes a durable pending symbol when file or declaration does not exist yet, while omitting planned still refuses -->.
- `kibi sync --refresh-symbol-coordinates` promotes resolved pending symbols from `status: "pending"` to `status: "active"` with exact coordinates, and `kibi check --staged` blocks commits with `pending_symbol_unresolved` while any symbol remains `status: "pending"` <!-- test: packages/cli/tests/operations/durable-pending-symbol-link.test.ts::refreshManifestCoordinates keeps pending symbols clean before code exists and promotes them to active once the declaration exists -->.
