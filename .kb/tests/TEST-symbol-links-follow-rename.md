---
title: A rename moves the links of a symbol record when kibi syncs
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - sync
  - symbols
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-symbol-links-follow-rename
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T22:30:08.332Z'
id: TEST-symbol-links-follow-rename
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-502d43ab5ca53a5f1b07fd86
    test_id: TEST-symbol-links-follow-rename
    scope: end_to_end
    outcome: passed
    code_snapshot: e225aadc6145e3c79747958de9e3431c4de716bd1ff0b908d0124858554ae19d
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-09T22:37:28.145Z'
    finished_at: '2026-12-09T22:37:29.056Z'
    artifact_digest: 2e62e36cf7d9272f62805c3e7bd03d31a9d9b98c826a57f67f47bfef85a9da9a
    contract_hash: 2ceb2702dce77fc2c2dfb523db01f26f5f9fd9ea999d819cb60f462e8a946436
    binding_hash: 7dddd6f27a4b8f7d31c0acf8af11a79e9b50c0a73017b54cce65acaf1a72d523
    fingerprint: 35df5fb78b26e869ced4b41e992b75921d98d71851ad0cbd89bb9921f516a477
    fingerprint_components:
      contract: 2ceb2702dce77fc2c2dfb523db01f26f5f9fd9ea999d819cb60f462e8a946436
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
      - symbol_id: SYM-test-symbol-links-follow-rename
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-symbol-links-follow-rename in a temporary Git repository: a committed rename of a function and its helper, an uncommitted one and a rename with a file move each move the records and report them, while a changed definition, two matching candidates and a record without links leave the manifest as it was. A false pass would be a manifest rewritten with the old title still present.
