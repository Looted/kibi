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
    receipt_id: PR-fd536d4d76ebe8f00dc4db8c
    test_id: TEST-pair-review-partner-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: dcd7ea1bf380f9aaf2a6b66eb142b73e16ad551d3a423b7ef62c06f7fc1e183e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T04:52:42.973Z'
    finished_at: '2026-12-14T04:54:36.985Z'
    artifact_digest: 537053258d4c828bcc9150a362184174c87592347e4c472ba97e4536ef359ed4
    contract_hash: b9f42f8b23f1445506143632ad2f0bd4fa909309484f4a7120aa90051f1eae22
    binding_hash: b32d1bdfa9c48b688515148c0b32abd910a1dae573b1db3c5f653c0dee6b22fe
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