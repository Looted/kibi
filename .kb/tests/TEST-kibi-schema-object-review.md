---
title: A review of a linked schema object reads it from Git trees, through the real CLI
status: active
sourceFile: packages/cli/tests/consumer/sql-schema-object-review.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-schema-object-review
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T03:55:50.540Z'
id: TEST-kibi-schema-object-review
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-99febe23c6f85fc702fc66b2
    test_id: TEST-kibi-schema-object-review
    scope: end_to_end
    outcome: passed
    code_snapshot: 68a49f8afaa229995d164ba4f1e5f16e8eb88e2c4635f3a7e1ce9e183ed1d8ef
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T17:56:58.054Z'
    finished_at: '2027-01-01T17:59:22.583Z'
    artifact_digest: 20ce1c2e7519c56958bdb0fb61ad875ca03a203a57f6606e2ea9411898f6b149
    contract_hash: f12b65fc08a1e957ff1dacc4a67591d03f9710f3d3adf83201b107cb15425653
    binding_hash: 3073837997e7961468e1f680ac5670fac76cf8b925cced4e0cac1cdecacefe86
    fingerprint: 0bf8b2c91a363193fa1a720065900b92d23e3db512970f92945796dcf819cd0d
    fingerprint_components:
      contract: f12b65fc08a1e957ff1dacc4a67591d03f9710f3d3adf83201b107cb15425653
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
      - symbol_id: SYM-test-cli-consumer-sql-schema-object-review
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Given a firm requirement linked to a function that a migration makes, when the object is reviewed through the CLI with the real SQL plugin, then a staged review reads the staged tree and HEAD and not the disk, migrations that do not run or lie behind a link out of the repository are refused, a change that swaps the schema plugin is read with the base's plugins, and a change in the definition of either of two entries that share a migration changes the hash.