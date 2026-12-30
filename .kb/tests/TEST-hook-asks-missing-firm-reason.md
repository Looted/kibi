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
    receipt_id: PR-146e64982c856d1822f311ff
    test_id: TEST-hook-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:15.669Z'
    finished_at: '2026-12-30T21:04:47.766Z'
    artifact_digest: eb3b80791a715b0d3a52465531d7dfc1bbdc9336d26b60a26481bd5f983a92cc
    contract_hash: a8f7082c5b6b704fb02fbc68e57572f3cc6d8a97f7583e965cd4bcbe5f5bcfbc
    binding_hash: fbf571d6751db57b50a74d1466ea6165cf9139364e7df7922c043779e3602389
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
