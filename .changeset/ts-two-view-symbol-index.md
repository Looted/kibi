---
"@getkibi/plugin-sdk": minor
"@getkibi/plugin-builtin": minor
"@getkibi/cli": minor
---

<!-- release: new -->
**Link unexported and nested TypeScript symbols without inflating coverage.** `kb_record`, `kb_upsert` (`implementedBy`), coordinate enrichment, and staged checks now share one two-view TypeScript declaration index so unexported route handlers, helpers, and unique nested `<Outer>.<inner>` functions resolve cleanly while unlinked internal declarations stay out of coverage counts.

- Added optional `exported?: boolean` to `SourceSymbolAnalysisV2` in `@getkibi/plugin-sdk` and unified `ts-morph-extractor`, `ts-morph-granularity`, and `ts-morph-enrichment` onto one syntax-only two-view index (`ts-morph-index.ts`) <!-- test: packages/cli/tests/operations/ts-two-view-symbol-index.test.ts::v1 emits only discoverable exported symbols while v2 emits both views with exported: false on internal declarations -->.
- Unexported top-level declarations, non-private members of unexported classes, and unique nested `<Outer>.<inner>` helpers resolve in `implementedBy`, granularity checks, and `kibi sync --refresh-symbol-coordinates`, while private class members (`private` / `#name`) remain refused <!-- test: packages/cli/tests/operations/ts-two-view-symbol-index.test.ts::collectGranularityCandidates and coordinate enrichment resolve unexported and nested helpers while refusing private class members -->.
- Unlinked internal (`exported: false`) declarations are filtered out before `lineOwnership` so they never trigger coverage obligations or steal line ownership from enclosing exported functions, while explicitly linked internal symbols are tracked by staged checks and firm-edit review <!-- test: packages/cli/tests/operations/ts-two-view-symbol-index.test.ts::unlinked internal symbols do not trigger coverage or steal enclosing line ownership, while explicitly linked ones are tracked -->.
