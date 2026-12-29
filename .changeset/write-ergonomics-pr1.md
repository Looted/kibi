---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->
**Clearer write refusals, automatic omitted fact keys, and MCP retry text.** `kb_upsert` now fills omitted `claim_key` and predicate `canonical_key` automatically, returns non-lossy aggregate-form retries for reversed relationships and type-preserving retries for typed-value mismatches, and surfaces non-lossy retries in MCP error text on text-only hosts; `kb_review_firm_edit` clarifies `holds` vs `keeps`/`changes`/`contradicted` and non-sibling reviews.

- MCP text-only hosts (and code-mode harnesses) now see a compact `Corrected input` line on non-lossy refusals while lossy retries remain omitted from error text. <!-- test: packages/mcp/tests/server/refusal-retry-text.test.ts::embeds a compact retry line on text-only hosts for non-lossy retries -->
- `kb_upsert` fills omitted `claim_key` (from `claim_text` on grounding facts) and omitted `canonical_key` (from `predicate_name` and `predicate_args` on predicate facts) via one shared serializer, reporting each in `derivedFields` while refusing mismatched sent keys. <!-- test: packages/cli/tests/operations/write-ergonomics-pr1.test.ts::fills omitted claim_key and leaves mismatched sent claim_key untouched for refusal -->
- `kb_upsert` now refuses a predicate fact whose sent `canonical_key` is not `predicate_name(arg,…)` built from its own name and arguments, where such a key was accepted before; send the derived key or leave the field out. <!-- test: packages/cli/tests/consumer/predicate-fact-keys.test.ts::kb_upsert refuses a predicate key that its name and arguments do not give -->
- `kb_upsert` uses an exhaustive structural retry map (`UPSERT_RETRY_HANDLERS`) covering non-lossy owner aggregate-form retries for reversed `{from, to, type}` edges, strict typed `value_*` mismatch retries that preserve declared `value_type` without silent coercion, symbol coordinate stripping retries, symbol batch split retries, and non-downgrading `plannedFacts` retries for ungrounded modeled claims. <!-- test: packages/cli/tests/operations/write-ergonomics-pr1.test.ts::rewrites REQ -> FACT on a fact upsert into one atomic req upsert with plannedFacts -->
- `kb_review_firm_edit` clarifies `holds` (confirms an open contradiction or assumption) in both its tool description and `nothingToConfirm` refusal with a not-ready neutral verdict + `statementVersion` retry, and clarifies non-sibling refusals with sibling-id retries when siblings exist. <!-- test: packages/cli/tests/consumer/sibling-rules.test.ts::a refused holds or non-sibling review says which verdict or sibling to send -->
