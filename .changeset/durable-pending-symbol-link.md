---
"@getkibi/cli": minor
"@getkibi/mcp": minor
---

<!-- release: behaviour -->
**Record rules before writing code with durable planned symbol links.** `kb_record` (`code[].planned: true`) and `kb_upsert` (`implementedBy[].planned: true`) now write a durable `status: "pending"` symbol link when recording a requirement before its declaration exists; `kibi sync --refresh-symbol-coordinates` promotes it to `active` once the declaration is written, and `kibi check --staged` blocks commits while any planned symbol remains unresolved.

- Added optional `planned: true` on `kb_record` `code[]` and `kb_upsert` `implementedBy[]`, keeping `symbol` required and forwarding `planned` through the single `kb_upsert` payload <!-- test: packages/cli/tests/operations/durable-pending-symbol-link.test.ts::kb_record forwards code[].planned: true into implementedBy[].planned: true while keeping symbol required -->.
- When `planned: true` is set and the file, or the declaration in it, is not written yet, `implementedBy` creates a durable `status: "pending"` symbol linked via `implements`, while omitting `planned: true` continues to refuse missing files and declarations <!-- test: packages/cli/tests/consumer/durable-pending-symbol-link.test.ts::is refused without planned, then held by the staged check until the code is synced -->.
- `planned: true` still refuses a name that several declarations share or that is a coarse link, a directory, and a file no symbol extractor reads <!-- test: packages/cli/tests/consumer/planned-implemented-by.test.ts::is refused for what the file already shows or no extractor can read -->.
- `kibi sync --refresh-symbol-coordinates` makes a pending symbol `active` only when the symbol extractor resolves its name to a declaration, never on a text match <!-- test: packages/cli/tests/consumer/planned-implemented-by.test.ts::is promoted only when the extractor resolves its name to a declaration -->.
- An existing symbol record with `status: pending` now blocks `kibi check --staged` with `pending_symbol_unresolved`, including one written before this release: write its declaration and run `kibi sync --refresh-symbol-coordinates`, or change its status <!-- test: packages/cli/tests/consumer/durable-pending-symbol-link.test.ts::is refused without planned, then held by the staged check until the code is synced -->.
