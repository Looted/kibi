---
title: Commit range check tests
status: passing
priority: must
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-17T15:50:20.194Z'
id: TEST-check-changed-base-range
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-changed-base-range
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-68be43a9e0804b946d906f0e
    test_id: TEST-check-changed-base-range
    scope: end_to_end
    outcome: passed
    code_snapshot: 3c6f7a067e2ab0504cd50a436afc932996f0113c1d34c22543841216caf9cbb4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T04:45:40.762Z'
    finished_at: '2026-12-23T05:00:42.571Z'
    artifact_digest: 5c21ff4846703d63d2865f3a37c6f5b5466a2cf198c28725dcfb2d6e20cdc427
    contract_hash: c13f8f7b41b1b85a8118e1f05955f6cd262e84bb2d40f1333189f820532a4183
    binding_hash: 1506311c2baeda480257263b1bc1d4783ef0ac6acb8bf50e0cfc72ff195cf1f6
    fingerprint: ec174d8daa02862e0fcf860d82ba22ecccb8ed2a66de3b0a73d8a407cf5ba006
    fingerprint_components:
      contract: c13f8f7b41b1b85a8118e1f05955f6cd262e84bb2d40f1333189f820532a4183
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
      - symbol_id: SYM-test-check-changed-base-range
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Builds a scratch repository for a range (merge-base as HEAD, the range's tree staged, the real repository untouched) and refuses bad refs and unrelated histories by code; runs kibi check --changed --base and kb_check changed:true with base on a repository whose range adds an unowned function and edits one that already had no owner: the new one refuses with exit 1, the edited one is inherited, and a range holding only inherited debt passes. A false pass would be a range judged against the working tree instead of its merge-base, or an inherited label on a symbol a requirement owned at the base.
