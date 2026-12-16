---
title: A governing statement is shown whole up to 1,200 characters, a longer one cut with a marker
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
    - symbol_id: SYM-test-search-answer-statement-length
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T11:18:56.139Z'
id: TEST-search-answer-statement-length
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-50c6ac919201e7159e44e822
    test_id: TEST-search-answer-statement-length
    scope: end_to_end
    outcome: passed
    code_snapshot: 3ce92b0bd427c3f4095e65a916611f31706fd51cda667fbf89851b7e9a01d5fe
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T12:29:20.597Z'
    finished_at: '2026-12-16T12:29:20.871Z'
    artifact_digest: ec6d7e83b298c53311fd37d37867031258498637875a735d1018f6bc4a5b11e8
    contract_hash: f647307d6e808573af25411d85d7e7a29773989a1737fab0319ec77adb92c0e1
    binding_hash: 6a9b7fd023484d66afe167233a73ce9fc209fc1e87813072a8844a6a82387a17
    fingerprint: 5bece9d831a4de25c6cf8bb66cf252bb49f16a82f1e015a528d17ac5176f8824
    fingerprint_components:
      contract: f647307d6e808573af25411d85d7e7a29773989a1737fab0319ec77adb92c0e1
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
      - symbol_id: SYM-test-search-answer-statement-length
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-answer-statement-length: a governing statement of up to 1,200 characters reaches the answer whole, a longer one is cut with a marker naming the kb_query call, and packages/cli/tests/search-answer.test.ts holds the cases.