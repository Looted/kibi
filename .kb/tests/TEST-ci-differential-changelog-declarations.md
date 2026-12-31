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
    receipt_id: PR-6743e131a43bf6e99c14b387
    test_id: TEST-ci-differential-changelog-declarations
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 51438cae760abccf6f08baff57dbc8aecf477157513829ce84fe7c0960bc91ec
    binding_hash: 89cb688b8a3a3c98d1c62e2736ab0bb38948a57366c890390a13891c97a2ba27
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
