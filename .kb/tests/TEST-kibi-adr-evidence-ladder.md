---
title: ADR evidence ladder through sync, upsert and prove with the packed CLI
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-adr-evidence-ladder
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T03:57:35.437Z'
id: TEST-kibi-adr-evidence-ladder
type: test
---
Runs the installed packed CLI on a sandbox repository with ADRs proved by the dependency boundary, conformance matrix, fault recovery and metamorphic recipes, and checks the level adr_proof_status reports for each, with a sampled-only ADR, a links-only ADR, an exempt ADR and a broken dependency boundary. The PL-Unit file packages/core/tests/adr_proof.plt covers the floors, gaps and retired ADRs.