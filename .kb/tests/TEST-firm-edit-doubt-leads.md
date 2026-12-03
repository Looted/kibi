---
title: A firm requirement in doubt leads the firm-edit review, before keeps
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-doubt-leads
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-03T21:35:49.689Z'
id: TEST-firm-edit-doubt-leads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-43f3b0e5ba095c3bd86bb174
    test_id: TEST-firm-edit-doubt-leads
    scope: end_to_end
    outcome: passed
    code_snapshot: 91868d6fa3e7c1ccc20d6fbb6a7798e98b31dceb686bdfe6732363917b1d28a0
    environment_hash: a70b371ca5e7178dc29713c06d65aceb0260439db6d5742938995a376022a547
    started_at: '2026-12-03T22:16:25.784Z'
    finished_at: '2026-12-03T22:16:26.354Z'
    artifact_digest: f4b2357d5fbdd3c00242adca9e402c3e17b3d8942ddcbd618ffaaa872204e975
    contract_hash: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
    binding_hash: 9985f6c2e1f81e61e9b73f0d77c92eae7f3d7b6a1fb454a26ed7b166dd770a09
    fingerprint: 9e46cddfbd5b922342eb873d9b694f5b9c7099d334c14d4edb2fae5ffda19d82
    fingerprint_components:
      contract: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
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
      - symbol_id: SYM-test-firm-edit-doubt-leads
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-firm-edit-doubt-leads. Added after the Dec 3 2026 benchmark run with Mistral Vibe and a second opinion on it.