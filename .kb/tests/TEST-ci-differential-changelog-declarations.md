---
title: Differential changelog marker tests
status: active
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-differential-changelog-markers
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-19T00:15:04.959Z'
id: TEST-ci-differential-changelog-declarations
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-06d122c659df3a60991a1164
    test_id: TEST-ci-differential-changelog-declarations
    scope: end_to_end
    outcome: passed
    code_snapshot: 79e7fbaad58f2870c2529d2c6b0795f7726a03d6e588ae6f907c40207a540245
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T00:23:23.442Z'
    finished_at: '2026-12-19T00:23:23.517Z'
    artifact_digest: cc23ad119ac80ccb0582bce26e39205cb19e0d698bb581bc3ad1794e79454fc6
    contract_hash: 51438cae760abccf6f08baff57dbc8aecf477157513829ce84fe7c0960bc91ec
    binding_hash: c8fb1b7f824d8b11438cf5d1aeb469ebbe50a3d3a114705e08c47f232aa0f809
    fingerprint: 683f089a4af26f46895c7b3d90e28e90aed1eecefb41b53f2d611d2e8b09fc0e
    fingerprint_components:
      contract: 51438cae760abccf6f08baff57dbc8aecf477157513829ce84fe7c0960bc91ec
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
      - symbol_id: SYM-test-ci-differential-changelog-markers
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
scripts/tests/differential-markers.test.ts checks that a changelog section counts only when it is newer than the package's published version, per package.
