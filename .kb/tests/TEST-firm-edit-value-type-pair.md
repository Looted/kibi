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
    receipt_id: PR-0d471715bb417ce5e77c6cfb
    test_id: TEST-firm-edit-value-type-pair
    scope: end_to_end
    outcome: passed
    code_snapshot: 16828587773ef8258bd1f98f96a43b8d8396ced635fcf25c4500463293bbec1b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-23T18:33:15.903Z'
    finished_at: '2026-12-23T18:37:35.877Z'
    artifact_digest: 932e109f7e3becc11ef5c62ec46a4872eefccb05cf9454b5b436c2edb0cf271d
    contract_hash: c21577ad47289826968daf3f4bd4dfbcbbb66d8bc0ec711ac7836a6cfa2cfec0
    binding_hash: 9ed6d6993fdeddfdf565f9271b4e34eb70c228e0f08ce376a70d400c2ef63fc5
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