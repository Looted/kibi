---
title: kb_upsert records a {type, target} relationship from the upserted entity when it can be the source, and otherwise refuses it with a {from, to, type} retry
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - mutation
  - modeling
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-reads-manifest-relationship-shape
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:57.309Z'
id: TEST-upsert-reads-manifest-relationship-shape
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1a2ab7dee5731b8ef342027c
    test_id: TEST-upsert-reads-manifest-relationship-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 2ae72c593814381461384171065bb643745f9844daccf12a047626fe397d6f4a
    binding_hash: 1050b046e5980105f4b5339a08ea8817ad5c412b432a2e8dcae0098b5064c843
    fingerprint: e0ff1be7e1e06200431eb9f5572712d4f0e73d1574079c0bd19ff6912078a56c
    fingerprint_components:
      contract: 2ae72c593814381461384171065bb643745f9844daccf12a047626fe397d6f4a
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
      - symbol_id: SYM-test-upsert-reads-manifest-relationship-shape
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-upsert-reads-manifest-relationship-shape: a relationship written {type, target} is rewritten to {from: the upserted entity, to: target, type} when the entity can be the source of that type by the entity-type table the manifest extractor and relationships.pl share, the result and its text list the rewrite as aliasesApplied, a canonical {from, to, type} row is written as before, and a row the entity cannot start is refused (write and dryRun, and a schema refusal before the operation runs) with a retry whose relationship is {from, to, type}: the target as the source when the type can only end at the entity's type, a named placeholder otherwise. A false pass would be a link recorded from the wrong end, a refusal without the retry shape, or a table that has drifted from the Prolog one.