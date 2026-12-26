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
    receipt_id: PR-b52a565ed66a71fad6f871e0
    test_id: TEST-cfamily-declaration-symbols
    scope: unit
    outcome: passed
    code_snapshot: 320f07153e9bd2f20dda28191e439f0ff2d565d90974d0646141813716031146
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T19:49:14.570Z'
    finished_at: '2026-12-26T19:49:16.895Z'
    artifact_digest: 59497439cbd260b1c0744e183215657233beb15be74a21e36dd8bb482d30685c
    contract_hash: fb2a0b66b9b4b28fa6c41c9384d8a3455075c49edfebd9ff4d5d1f8265fa5bfe
    binding_hash: ee4b102b567b37c0b87951ab4d030167679c9672fb3b04367fff0b799dbf385e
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
