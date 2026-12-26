---
title: A pair review against a requirement in doubt says so on kb_upsert
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - pair-review
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-pair-review-partner-doubt
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-03T21:36:22.290Z'
id: TEST-pair-review-partner-doubt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-390777c1c76fce7c5d1eeb13
    test_id: TEST-pair-review-partner-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: 776f7fc7a581b5c0349de39cbf305d54857c74ea0416811dbe3171f500665449
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T12:29:32.998Z'
    finished_at: '2026-12-26T12:29:33.138Z'
    artifact_digest: 77fd4fd59f7261236ab7f141c3e36f82c0cd11486ebcb11b50e9c163d867d18e
    contract_hash: b9f42f8b23f1445506143632ad2f0bd4fa909309484f4a7120aa90051f1eae22
    binding_hash: 9138051ae4bab8b09ba589937ded846c486c75fa5cf256851ab34689b6deb0fa
    fingerprint: a364b31edf99c776ce016fc403f5f5830d8b00ca76a60aeb25e12fa7dbafc057
    fingerprint_components:
      contract: b9f42f8b23f1445506143632ad2f0bd4fa909309484f4a7120aa90051f1eae22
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
      - symbol_id: SYM-test-pair-review-partner-doubt
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-pair-review-partner-doubt. Added after the Dec 3 2026 benchmark run with Mistral Vibe and a second opinion on it.