---
title: Packed CLI exposes the current KB schema version
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-cli-schema-version-surface
      target: default
  success_policy: all_required_first_attempt
id: TEST-e2e-schema-version-surface
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d3107d1ddfedff625af00c5c
    test_id: TEST-e2e-schema-version-surface
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 917d8c0d204f88993958886f633f0a9421e6c2d89e444e5124e76423ae7487b7
    binding_hash: d29f3642b43975a14c01ee05e14b26d243878962f3439fd530063c7288a1075e
    fingerprint: 1ec9d10fa085b0d11545b0706b906c620c3737ddaa7ff3ce2602598d94ed1c8a
    fingerprint_components:
      contract: 917d8c0d204f88993958886f633f0a9421e6c2d89e444e5124e76423ae7487b7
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
      - symbol_id: SYM-e2e-test-cli-schema-version-surface
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---

Packed end-to-end regression for packed cli exposes the current kb schema version.
