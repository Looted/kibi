---
title: kibi migrate derives inventories for requirements HEAD does not contain
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-sync-inventory-demand
      target: default
    - symbol_id: SYM-test-upgrade-boundary
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:05:23.421Z'
id: TEST-migrate-derives-inventories-new-requirements
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d09a47aba0dd9ee66671fb07
    test_id: TEST-migrate-derives-inventories-new-requirements
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: ed353ab85c80d2c4edbe019dc3b5699f41086b6d3630f36965dbb0427844d0ee
    binding_hash: 133db78fbd6cb67b13490f61b20e27c2ed920f70b23b1bf7b19a8d8a8375c7df
    fingerprint: 12495e554eca92a2c6faf2cb6c991c4a6d54637dd08424fb4dc333bfb0c28908
    fingerprint_components:
      contract: ed353ab85c80d2c4edbe019dc3b5699f41086b6d3630f36965dbb0427844d0ee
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
      - symbol_id: SYM-test-sync-inventory-demand
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-upgrade-boundary
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that migrate derives inventories for requirements the HEAD commit lacks and keeps the demand rule for the others.