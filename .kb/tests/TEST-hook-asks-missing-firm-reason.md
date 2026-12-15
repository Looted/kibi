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
    receipt_id: PR-a4d896b1dc99665149e0a531
    test_id: TEST-hook-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: d1d9e415ea50bf2a8be10bc9b9fe86c5bb8bb3e9b74377563af23a64ac73d309
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-15T18:44:08.948Z'
    finished_at: '2026-12-15T19:03:10.160Z'
    artifact_digest: 1f25b314dbe17aba60a3d19174805712db88be48abc148cd067d972565a522da
    contract_hash: a8f7082c5b6b704fb02fbc68e57572f3cc6d8a97f7583e965cd4bcbe5f5bcfbc
    binding_hash: 92f9a3dd80741002761d58225ad5b2c601c606f05440e627cbed4463bb1a455f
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
