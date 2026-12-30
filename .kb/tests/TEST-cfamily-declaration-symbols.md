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
    receipt_id: PR-7ee3255fb1f5042fc650d100
    test_id: TEST-cfamily-declaration-symbols
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: fb2a0b66b9b4b28fa6c41c9384d8a3455075c49edfebd9ff4d5d1f8265fa5bfe
    binding_hash: 8e96bb2f7d9cc9dfec7d7229464cd09d2a765fee470e195d9b851848b6617ee7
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
