---
"@getkibi/plugin-sdk": minor
"@getkibi/plugin-builtin": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->
**Link unexported and nested TypeScript symbols without inflating coverage.** `kb_record`, `kb_upsert` (`implementedBy`), coordinate enrichment, and staged checks now share one two-view TypeScript declaration index so unexported route handlers, helpers, and unique nested `<Outer>.<inner>` functions resolve cleanly while unlinked internal declarations stay out of coverage counts.

- Added optional `exported?: boolean` to `SourceSymbolAnalysisV2` in `@getkibi/plugin-sdk` and unified `ts-morph-extractor`, `ts-morph-granularity`, and `ts-morph-enrichment` onto one syntax-only two-view index (`ts-morph-index.ts`) <!-- test: packages/cli/tests/operations/ts-two-view-symbol-index.test.ts::v1 emits only discoverable exported symbols while v2 emits both views with exported: false on internal declarations -->.
- Unexported top-level declarations, non-private members of unexported classes, and unique nested `<Outer>.<inner>` helpers resolve in `implementedBy`, granularity checks, and `kibi sync --refresh-symbol-coordinates`, while private class members (`private` / `#name`) remain refused <!-- test: packages/cli/tests/consumer/upsert-implemented-by-internal.test.ts::links unexported and nested declarations and refuses a private class member -->.
- Unlinked internal (`exported: false`) declarations add no coverage obligations and take no lines from the function around them, while linked ones are tracked by staged checks and firm-edit review <!-- test: packages/cli/tests/operations/ts-two-view-symbol-index.test.ts::unlinked internal symbols add nothing, and a linked nested one leaves its enclosing symbol edited -->.
- **Now refused:** a link on a class whose public methods Kibi can now address, including a class expression (`export const X = class {...}`), a CommonJS class in a `.js` file and a class the file does not export, is refused by `kb_upsert` as coarse; link the methods, or set a `granularity_reason` <!-- test: packages/cli/tests/consumer/nested-link-gates.test.ts::is refused by upsert and flagged by kibi check and kibi check --staged -->. `kibi check` and `kibi check --staged` report such a link already in the manifest the same way.
- **Now refused:** `kibi check --staged` judges a change inside a linked declaration as a change of every linked declaration around it too, so the firm rule of a function or class is not lost by linking a helper or method inside it <!-- test: packages/cli/tests/consumer/nested-link-gates.test.ts::leaves a change that changes it gated by the firm rule of its function -->.
