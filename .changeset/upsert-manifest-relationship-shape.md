---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**`kb_upsert` reads a relationship written as `{type, target}`.** A symbol upserted with `relationships: [{type: "implements", target: "REQ-x"}]`, the shape `.kb/symbols.yaml` uses, is now recorded as `{from: <the symbol>, to: "REQ-x", type: "implements"}` instead of failing validation, and the result lists the rewrite in `aliasesApplied`. When the upserted entity cannot start that type (a symbol with `verified_by`), the call is refused with a `retry` carrying `{from, to, type}`: the target as `from` and the entity as `to` when the type can only end at that entity's type, otherwise a `<placeholder>` naming the source. `dryRun` lists the same input as its next action. `{from, to, type}` is accepted as before.

Technical summary: `normalizeUpsertInput` (`cli/src/operations/mutation/upsert-input.ts`) runs as the operation's input `normalize` (before schema validation) and again in `executeUpsertRequest`, deciding by the same entity-type table as the manifest extractor (`VALID_RELATIONSHIP_DIRECTIONS`, now exported and checked against `schema/relationships.pl`). A row it cannot start is refused with the `relationship_source_unreachable` issue; the retry comes from `retryForIssues` (the write and `withDryRunRetry`) and from the new `InputRecovery.refineRetry` hook on a schema refusal. kb_upsert's result schema gains `aliasesApplied`.
