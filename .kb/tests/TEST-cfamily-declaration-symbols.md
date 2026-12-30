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
    receipt_id: PR-883ce181eb51665a9f385f0b
    test_id: TEST-cfamily-declaration-symbols
    scope: unit
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:45:31.898Z'
    finished_at: '2026-12-30T11:29:35.430Z'
    artifact_digest: 19291ef84817058709de4888b2e0a992ff2d2c3215efeb41a96bf4f8b07e24bd
    contract_hash: fb2a0b66b9b4b28fa6c41c9384d8a3455075c49edfebd9ff4d5d1f8265fa5bfe
    binding_hash: 47b8da6946c0c22da30eaf3bdbdb8dee4593037d480f6ff9daa4974c7b85e84f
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
