---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**`kb_upsert` fills in what it can compute.** A requirement write no longer fails on the semantic inventory version, source field, source hash or logic claims: Kibi derives them from the statement, and a value you send that is stale or malformed is replaced instead of refused. An update that only adds a link no longer needs `properties.title` and `properties.status`; the stored ones are kept. The result lists each value Kibi filled in or replaced in `derivedFields`. A claim's `status` in `semantic_inventory`, `why`, `origin` and `firmness` are still yours, and the coherence checks (missing propositions, a firm decision, unresolved symbols, pair reviews) still refuse as before.

Technical summary: `validateUpsertForCommit` strips `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash` and `logic_claims` from a requirement payload before judging it, so the existing inventory derivation (`withServerSemanticInventory`) always applies, and `inheritStoredIdentity` reads the stored entity only when title or status is missing. `derived-fields.ts` builds the `{field, action: filled|replaced|ignored}` report returned as `derivedFields` by `kb_upsert` and `kb_validate_upsert`. The input schema no longer requires `properties.title` and `properties.status` (a create without them is still refused by entity validation) and no longer constrains the version constant, hash pattern, source-field enum or claim-key pattern of the derived fields. Contract goldens and MCP fixtures are regenerated.
