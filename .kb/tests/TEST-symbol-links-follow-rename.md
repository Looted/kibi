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
    receipt_id: PR-275f588ad6bcaacb351f3930
    test_id: TEST-symbol-links-follow-rename
    scope: end_to_end
    outcome: passed
    code_snapshot: 70b138f5ac3a55789a209778f2c2de66e11875ae292ef9a077b325cc19b233d2
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T03:09:05.582Z'
    finished_at: '2026-12-26T03:10:07.204Z'
    artifact_digest: 378cb99f89cde27bb4782222cbe96a8ebbe1dfd6d429a3d90363846bde0f3102
    contract_hash: 2ceb2702dce77fc2c2dfb523db01f26f5f9fd9ea999d819cb60f462e8a946436
    binding_hash: 0aec617e374c341fa17e0d6ebaf77cadb745deeb015b3686574e5027ef3d6f91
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
Proves REQ-symbol-links-follow-rename in a temporary Git repository: a committed rename of a function and its helper, an uncommitted one and a rename with a file move each move the records and report them, while a changed definition, two matching candidates and a record without links leave the manifest as it was. A false pass would be a manifest rewritten with the old title still present. The consumer test renames a linked function and its callers with sed, runs kibi sync, kibi check --staged and a commit, and expects one record with the new title, the requirement still listed for the file, and no second record.
