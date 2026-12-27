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
    receipt_id: PR-5cf064d45240277b3bef4e9e
    test_id: TEST-firm-edit-value-type-pair
    scope: end_to_end
    outcome: passed
    code_snapshot: 67bf4b7591644af4d4277b0fd22d94341278b444a0c6f129a6ef77c3b79ab75a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-27T19:14:51.414Z'
    finished_at: '2026-12-27T19:18:26.205Z'
    artifact_digest: 140c860e4ba46f0561e45267d165f5eec32eef5a8d2ac60feabea20dc19c3701
    contract_hash: c21577ad47289826968daf3f4bd4dfbcbbb66d8bc0ec711ac7836a6cfa2cfec0
    binding_hash: f49a6f17920fd63ee8aad5eb09fdf2a494cff21adb9aafb45c835310ab277e5c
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