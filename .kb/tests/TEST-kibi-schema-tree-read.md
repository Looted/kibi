---
title: A schema read from a Git tree agrees with the disk read of the real SQL plugin
status: active
sourceFile: packages/cli/tests/schema-objects/tree-plugin.test.ts
verification_scope: integration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-schema-objects-tree-plugin
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T01:17:08.309Z'
id: TEST-kibi-schema-tree-read
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2f9ea7db73fc86810e42dc08
    test_id: TEST-kibi-schema-tree-read
    scope: end_to_end
    outcome: passed
    code_snapshot: 31b33df5cdbfd09e4c8eee384af40032c69be0fa163712c6b770ffb49fdd816a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T03:26:07.676Z'
    finished_at: '2027-01-01T03:27:03.164Z'
    artifact_digest: 90994ba2c11ab805c93f6464031cf1c6fa54f33001e5073e7dc14eaa887fada1
    contract_hash: fe3296ed5f37dabf4afa028394dc9993ceca08e105d25eb15598170491f47d69
    binding_hash: 4df5e0b9c25c7c0f85ede21dc884f07b6668d8c1caa6a1daa267db7ad6b9930d
    fingerprint: 2c14b94ca7b38dd26859927d48a886ef796399811aabf3d0c427e0934650fc4a
    fingerprint_components:
      contract: fe3296ed5f37dabf4afa028394dc9993ceca08e105d25eb15598170491f47d69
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
      - symbol_id: SYM-test-cli-schema-objects-tree-plugin
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A repository is committed and its tree is read through the real SQL plugin. The objects must be those the disk read of the same files gives: files an entry takes that are not named .sql, links through linked folders and files that do not run are read and refused alike, and a submodule an entry can reach is refused. The other two files check the copy of a tree and the entries, plugins and hashes of a comparison.
