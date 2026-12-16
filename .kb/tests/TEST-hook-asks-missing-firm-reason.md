---
title: A hook asks for the reason a firm requirement lacks
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - reason
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hook-asks-missing-firm-reason
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-15T16:25:50.866Z'
id: TEST-hook-asks-missing-firm-reason
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-907f0ec5e56234e72407d98a
    test_id: TEST-hook-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 82acd7f452cddb9a8015c55dd809df15cf923ce1e4bfc04cb5f03a77d496a0b0
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T09:03:45.571Z'
    finished_at: '2026-12-16T09:05:57.542Z'
    artifact_digest: df51360fb068e17bfa0aa95fda0a8458a4784537b662137fb4e8211dd7364ced
    contract_hash: a8f7082c5b6b704fb02fbc68e57572f3cc6d8a97f7583e965cd4bcbe5f5bcfbc
    binding_hash: 0da068fa4f6d28d13a2c1556a0606fe30693badc4ba683a4f68f70f1a47bf767
    fingerprint: d51d709b1242e3667a81ccd24baf85735a9db4b3cb80508973d5e890634880bc
    fingerprint_components:
      contract: a8f7082c5b6b704fb02fbc68e57572f3cc6d8a97f7583e965cd4bcbe5f5bcfbc
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-hook-asks-missing-firm-reason
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-hook-asks-missing-firm-reason: the read hook rows, the edit snippet's Why line and the firm-edit notice each end with the line that asks the agent to record the person's reason when a firm requirement records none, and show nothing of the kind for a default requirement or a recorded reason.
