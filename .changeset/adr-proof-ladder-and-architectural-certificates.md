---
"@getkibi/core": minor
"@getkibi/cli": minor
"@getkibi/runtime": patch
---

<!-- release: new -->

**First-class ADR proof ladder and 4 architectural proof certificate kinds.** `ADR-*` entities now support semantic claims, `required_evidence` (defaulting to `tested` for current `firm` ADRs), `proof_exempt`/`proof_exempt_reason`, and scenario/test/fact traceability relationships, backed by `adr_proof.pl` and four architectural certificate kinds (`dependency_boundary`, `conformance_matrix`, `metamorphic`, and `fault_recovery`).

### Technical summary

- Extended `packages/cli/src/public/schemas/domain-zod.ts` and regenerated `entities.pl`, `relationships.pl`, and `entity.schema.json` so `adr` supports semantic fields, `required_evidence`, `proof_exempt`, `proof_exempt_reason`, `retired_reason`, and `constrains`/`requires_*`/`specified_by`/`verified_by`/`validates` relationships. <!-- test: packages/core/tests/adr_proof.plt::firm_adr_defaults_to_tested_and_detects_gaps -->
- Added `packages/core/src/adr_proof.pl` and registered `adr_proof_status` over the typed JSON-RPC transport, handling `satisfied`, `exempt`, `retired`, and `incomplete` ADR states. <!-- test: packages/core/tests/adr_proof.plt::proof_exempt_and_retired_adrs -->
- Added Prolog verification in `packages/core/src/code_certificates.pl` and `packages/core/src/claim_obligations.pl` plus typed TypeScript builder `buildArchitecturalCertificate` in `packages/cli/src/public/proof-certificates.ts` for `dependency_boundary`, `conformance_matrix`, `metamorphic`, and `fault_recovery` certificates. <!-- test: packages/cli/tests/public/architectural-certificates.test.ts::builds dependency_boundary certificates and computes disallowed edge violations -->
