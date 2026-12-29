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
    receipt_id: PR-7275e6b174b79766cb20b46f
    test_id: TEST-upsert-reads-manifest-relationship-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: b44be34eee210156735abd6359e6f47a84ace62c7a7a322fa775033ca3bd0a30
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T04:25:02.422Z'
    finished_at: '2026-12-29T04:25:07.118Z'
    artifact_digest: 9c170e62333fc7050dabd748a2e6ade698385489e6192a6c09e23dd9d26e14a8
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