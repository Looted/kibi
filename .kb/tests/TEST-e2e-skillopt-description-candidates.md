---
title: A composed description candidate is frozen and is what the target reads, through the CLIs with a stub model
status: passing
priority: should
tags:
  - skillopt
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-skillopt-description-candidates
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-e2e-skillopt-description-candidates
    target: default
    native_id: documentation/tests/e2e/skillopt-description-candidates.e2e.ts::skillopt description candidates e2e
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-06: let SkillOpt optimize the skill description, not just the body Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 6): "Ok"'
  recorded_at: '2026-10-06T00:22:45.349Z'
id: TEST-e2e-skillopt-description-candidates
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d3e21a36fb6e5e5b54a28ed9
    test_id: TEST-e2e-skillopt-description-candidates
    scope: end_to_end
    outcome: passed
    code_snapshot: c9012fb2748a3b6a066972df275e3e78def51ff547bd0f9616ba82e0a6b4db24
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-11T09:14:02.828Z'
    finished_at: '2026-12-11T09:18:39.611Z'
    artifact_digest: 59a4a4ad5edfa9635734521165a04ca1d0bb7e99e0ede3635c0c87514e8baced
    contract_hash: b41d69f045955d0d65f08c3ae8244ad1d63b1d5de5678bfa602248b760e6466d
    binding_hash: 3481285aaefadf5f776389ee4e1f20c5237271f2e0000820faa6cce8c7704ae1
    fingerprint: 8236ca468c3c8cb41de2114de6528fcb1605b416eaa97c3ae6e9e2783592050a
    fingerprint_components:
      contract: b41d69f045955d0d65f08c3ae8244ad1d63b1d5de5678bfa602248b760e6466d
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: a1778b26901ffded24465f6f4ee4226184ccd275d17d733042fd2e99ff18eb8d
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-e2e-skillopt-description-candidates
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---

## Context
Agents decide whether to load a skill from its description, so a candidate may replace the description too. This proves that compose freezes it and the target reads exactly that text. Source: commit "prove description candidates end to end".
