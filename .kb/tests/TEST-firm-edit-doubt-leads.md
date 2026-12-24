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
    receipt_id: PR-47b1a1f803bd3895645dedb7
    test_id: TEST-firm-edit-doubt-leads
    scope: end_to_end
    outcome: passed
    code_snapshot: 3236e2b639791348914703e117a90b9688b3ff8340e76233f925bd55996b05ed
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T01:35:01.965Z'
    finished_at: '2026-12-24T01:35:52.193Z'
    artifact_digest: 751ed4181fb92aba246bcbb5dabf48b9d5c458e85b47b0a1af898bd03e2c3ff9
    contract_hash: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
    binding_hash: c985f8c70d946aa910edb19ed913dbe6343060246cc01756d4cc98bcf7ebdca5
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