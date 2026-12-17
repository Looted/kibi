---
title: A kb_search answer cuts evidence before what governs
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - answer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-answer-cuts-governing-last
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:47.773Z'
id: TEST-search-answer-cuts-governing-last
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3fab5b499d5c333b35f5ee57
    test_id: TEST-search-answer-cuts-governing-last
    scope: end_to_end
    outcome: passed
    code_snapshot: b843ed62643bf78f42c0156e30b1a01e677136c76ae7447d1ee3edf3b6f5663f
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T12:25:37.604Z'
    finished_at: '2026-12-16T12:26:58.625Z'
    artifact_digest: edcae3357cc2d015c7d5aef8e27cd21c90dc53ad3575135aa52da92bdc08b890
    contract_hash: a83fcb0ac103697fb1b21cdd3a11155d037520c0529a2d0b63c790c60c09c54c
    binding_hash: 7203534761b91f24df570f97073ade9662ba05b0e672d722b58e81ce4302caac
    fingerprint: 34568034cf3efc95b3b2a57eb66aaf618ae1e51c25c6ff51e723916853a67dc2
    fingerprint_components:
      contract: a83fcb0ac103697fb1b21cdd3a11155d037520c0529a2d0b63c790c60c09c54c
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
      - symbol_id: SYM-test-search-answer-cuts-governing-last
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-answer-cuts-governing-last: see the scenarios it validates.