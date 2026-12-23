---
"@getkibi/core": minor
"@getkibi/cli": minor
---

<!-- release: new -->

**An ADR can be graded from test receipts and claim certificates.** An architecture decision that states an invariant now carries the claim, exemption and evidence-floor fields of a requirement, links to scenarios, tests and facts, and gets an evidence level from the engine's `adr_proof_status` method. No check enforces an ADR's floor. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::grades an ADR from receipts and certificates, never from links -->

### Technical summary

- `kibi sync` and `kibi upsert` keep an ADR's `semantic_text`, `logic_claims`, `semantic_inventory`, `required_evidence`, `proof_exempt`, `proof_exempt_reason` and `retired_reason`, and accept its `specified_by`, `verified_by`, `validates`, `constrains` and `requires_*` links from either write path. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::grades an ADR from receipts and certificates, never from links -->
- An ADR reads `tested` only with fresh passing end-to-end receipts for every linked scenario, and `proved` only when certificate bindings also decide every applicable claim; links alone earn neither. Its floor defaults to `tested` when firm and `unverified` otherwise. <!-- test: packages/core/tests/adr_proof.plt::links_alone_earn_nothing -->
- `docs/proving-requirements.md` shows how to prove a dependency boundary, a conformance matrix, fault recovery and a metamorphic relation with the `source`, `exhaustive` and `property` proof kinds.
