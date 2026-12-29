---
title: Unions, aliases, out-of-line definitions, conversion functions and C# enums, operators, indexers, delegates and events are read with their locators
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-declaration-symbols-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-26T06:55:04.889Z'
id: TEST-cfamily-declaration-symbols
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f8b7a56c6ee738947c6c3ce8
    test_id: TEST-cfamily-declaration-symbols
    scope: unit
    outcome: passed
    code_snapshot: 8442a441b41f95e867780bf8a665f0428da8c466f3b5e9e73442c523bee6b0a2
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T22:10:51.880Z'
    finished_at: '2026-12-27T22:13:44.946Z'
    artifact_digest: 718e3488835c5b3ac380eef9a1087bd3712d9155b6a01fd0ed4aa780f76477eb
    contract_hash: fb2a0b66b9b4b28fa6c41c9384d8a3455075c49edfebd9ff4d5d1f8265fa5bfe
    binding_hash: 5c4ea099b545888a286d5d3a2ff2764bedfa815abffa47831790037bd83fe43b
    fingerprint: 9ae1b67b7974601e81cce9cfa1f637d96819314c0ea090eae7f286f4b9ebbd03
    fingerprint_components:
      contract: fb2a0b66b9b4b28fa6c41c9384d8a3455075c49edfebd9ff4d5d1f8265fa5bfe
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
      - symbol_id: SYM-cfamily-declaration-symbols-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

An independent line scan of C, C++ and C# sources from package registries found definitions that were left out of analyses reported as complete. This test reads each such form and checks its locator, the declaration it shares a locator with, and that names local to a function body are not added.
