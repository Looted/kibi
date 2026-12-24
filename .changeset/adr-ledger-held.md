---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**An ADR's claim ledger is now checked against its statement.** A ledger that no longer matches the decision now fails ingestion, and ADR front matter that Kibi used to ignore now quarantines the file until it is fixed. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::an ADR ledger is held to the requirement boundary --> <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::malformed ADR claim front matter is refused --> Run `kibi sync` to see which ADRs are affected.

Technical summary:

- An ADR that carries `semantic_inventory`, `semantic_inventory_version` or `semantic_source_hash`, and is not superseded or deprecated, is held to the same boundary as a requirement: the source hash and spans match the statement, the ledger has one entry per proposition and each `modeled` entry has one grounding link. `kibi upsert`, `kibi sync` and `kibi check --staged` refuse a ledger that does not. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::an ADR ledger is held to the requirement boundary -->
- `kibi sync` reports such a file as `INVENTORY_INGESTION_FAILED` with the errors, for example `semantic_source_hash must equal the SHA-256 hash of semantic_text`. Fix it with `kibi migrate`, or send the changed `semantic_text` through `kibi upsert`, which re-derives the stored ledger and records a new claim as `missing`. An ADR without a ledger stays valid and never reads `proved`.
- These ADR fields are now refused with `SOURCE_EXTRACTION_FAILED`: `proof_exempt` other than `true` or `false` (`Invalid proof_exempt; expected true or false`), an empty or non-text `proof_exempt_reason` or `retired_reason` (`Invalid retired_reason; expected a non-empty string`), a non-text `semantic_text` or `semantic_source_hash` (`/semantic_text: must be string`), a `semantic_source_field` other than `semantic_text`, `text_ref` or `title`, and a `semantic_inventory_version` other than `kibi.semantic-inventory.v1`. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::malformed ADR claim front matter is refused -->
- To fix one, edit the front matter as the message says, or remove the field, then run `kibi sync`; `kibi check` blocks while the file is quarantined.
