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
    receipt_id: PR-c498143e35eac57b4eec71a0
    test_id: TEST-firm-edit-doubt-leads
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:56:12.173Z'
    finished_at: '2026-12-31T02:30:13.720Z'
    artifact_digest: bbd2c39d31fe5bb47f4463977a8a2f4b8681d56cf10f8e58a0d9325ad41be4a5
    contract_hash: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
    binding_hash: 369b3454d604afbe073db6eedd38651564302cf25ca3df0a7199ad690fde8289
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