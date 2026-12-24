---
"@getkibi/core": minor
"@getkibi/cli": minor
---

<!-- release: new -->

**An ADR can be graded from test receipts and claim certificates.** An architecture decision that states an invariant now carries the claim, exemption and evidence-floor fields of a requirement, links to scenarios, tests and facts, and gets an evidence level from the engine's `adr_proof_status` method. No check enforces an ADR's floor. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::grades an ADR from receipts and certificates, never from links -->

### Technical summary

- An ADR keeps its claim, exemption, evidence-floor and retirement fields through sync and upsert, and either write path accepts its links to scenarios, tests and facts. <!-- test: documentation/tests/e2e/packed/adr-evidence-ladder.test.ts::grades an ADR from receipts and certificates, never from links -->
- An ADR reads `tested` only with fresh passing end-to-end receipts for every linked scenario, and `proved` only when certificate bindings also decide every applicable claim; links alone earn neither. Its floor defaults to `tested` when firm and `unverified` otherwise. <!-- test: packages/core/tests/adr_proof.plt::links_alone_earn_nothing -->
- `docs/proving-requirements.md` shows how to prove a dependency boundary, a conformance matrix, fault recovery and a metamorphic relation with the `source`, `exhaustive` and `property` proof kinds.
