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
    receipt_id: PR-15258af9c26c29867b8321d0
    test_id: TEST-migrate-derives-inventories-new-requirements
    scope: end_to_end
    outcome: passed
    code_snapshot: dc7e0e14e1cfcc0721fa9011e4a26f9defa9cc582e9313a1aabcffcc3cf49d56
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T08:11:30.246Z'
    finished_at: '2026-12-17T08:11:39.463Z'
    artifact_digest: eb9249bd83794a480c606db26cc79a8d54d83352005a9088c43e0a2f857c3f7d
    contract_hash: ed353ab85c80d2c4edbe019dc3b5699f41086b6d3630f36965dbb0427844d0ee
    binding_hash: 441359d3b6e2a1b00c07b689522ad06c9c704dce94d5a7da70ca1c5952ec64e3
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