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
    receipt_id: PR-1281256ddb47753888986095
    test_id: TEST-hook-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 3f716e435cb1ebadf3aa47528b5fae686f6b1fec8ec830a28e7fa82615a8032a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T06:47:30.298Z'
    finished_at: '2026-12-16T06:53:52.266Z'
    artifact_digest: 3ed95f30f8face5f338f7207b71b75dbb4508b186f4128cb74482e6ac624809e
    contract_hash: a8f7082c5b6b704fb02fbc68e57572f3cc6d8a97f7583e965cd4bcbe5f5bcfbc
    binding_hash: ebfd6001e1df7bbe072763d09e4a5261fdcb22275b949677c8b126c0bdeb3559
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
