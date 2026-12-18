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
    receipt_id: PR-2fb30d09978102f63e27b766
    test_id: TEST-firm-edit-doubt-leads
    scope: end_to_end
    outcome: passed
    code_snapshot: f54b4e94c5451ae34fd9a296bb5dfabb6d0ec6fd8442dc0c9dcfabc5b9195790
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:53:09.531Z'
    finished_at: '2026-12-18T16:53:27.909Z'
    artifact_digest: 9ff5340551cbc3440ce675e9e67d84a00bb3ee53ce42a31fa4fc33148b3d81e5
    contract_hash: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
    binding_hash: 69b5d5fea0b7a53b557c2378c31fbc4bbeca9fcfc0173aeef1a794bff68d3a01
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