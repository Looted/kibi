---
title: A value and a type of one name are one firm-edit symbol to the gate and to its review
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-kind-matrix
      target: default
    - symbol_id: SYM-test-firm-edit-comment-only-unit
      target: default
    - symbol_id: SYM-test-firm-edit-review-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T14:02:08.904Z'
id: TEST-firm-edit-value-type-pair
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5887372ffbac61ad6af66e57
    test_id: TEST-firm-edit-value-type-pair
    scope: end_to_end
    outcome: passed
    code_snapshot: df1ab84c2b1f508e5a87e47547afaea36d61a88d9fa740f4e0a9d28779b4914c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T04:29:54.658Z'
    finished_at: '2026-12-23T04:33:17.700Z'
    artifact_digest: e7f760df805a4a722bc0e7cbe7a0a29a4c2913e761fd9d0c2d2b29ae2dd9a8f0
    contract_hash: c21577ad47289826968daf3f4bd4dfbcbbb66d8bc0ec711ac7836a6cfa2cfec0
    binding_hash: 948144bfa0c4d5c5a94382672537d369351376dda582381a9d9091845e44b185
    fingerprint: 6c8f40131c1ff114f0e2222f340546d112179fbdfcafaa6b027a1e4f8302366e
    fingerprint_components:
      contract: c21577ad47289826968daf3f4bd4dfbcbbb66d8bc0ec711ac7836a6cfa2cfec0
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
      - symbol_id: SYM-test-firm-edit-kind-matrix
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-firm-edit-comment-only-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-firm-edit-review-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the commit gate and kibi review-firm-edit read a value and a type of one name as one symbol, that a review clears an edit of either half, that deleting the type is a firm edit, and that every edit kind of a declaration has the documented verdict. Tests: the edit kind matrix consumer suite, the comment-only unit suite and the review suite