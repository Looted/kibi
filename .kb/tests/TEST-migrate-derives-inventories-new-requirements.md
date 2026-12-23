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
    receipt_id: PR-474cac15ac0f3e7c7f3cd09e
    test_id: TEST-migrate-derives-inventories-new-requirements
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c51521ee463195ee9590351ed1297364c4794a2cd7dce44ada04903a613b5fd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T16:04:45.812Z'
    finished_at: '2026-12-23T16:05:25.311Z'
    artifact_digest: 33a59520a6cdd331970a684d07d2d872eda9c75a974abb64d229f82e50c5c7be
    contract_hash: ed353ab85c80d2c4edbe019dc3b5699f41086b6d3630f36965dbb0427844d0ee
    binding_hash: 748aed6d638c3f0ba79b0c645657247b8860afd4db4fd0a9ddbecd5236c1c50b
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