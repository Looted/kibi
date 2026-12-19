---
title: Syntax-only TypeScript provider tests
status: passing
priority: must
verification_scope: end_to_end
tags:
  - plugins
  - symbols
  - typescript
  - performance
origin:
  kind: agent
  recorded_at: '2026-11-17T06:00:00.000Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-builtin-ts-syntactic-parse
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-builtin-ts-syntactic-parse
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c8b3eaec0373d4c717485938
    test_id: TEST-kibi-builtin-ts-syntactic-parse
    scope: end_to_end
    outcome: passed
    code_snapshot: b48bf950e0a7078f9acb24d934b8d93c4707f7074e66112be195c3bef8932ad7
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T18:55:11.898Z'
    finished_at: '2026-12-18T19:02:22.543Z'
    artifact_digest: 31b5299222d8224540c6072151a3e08c961eb6c6f2f742ac0c18c66d0a67f138
    contract_hash: e815d5aefc25d2c632e3af1fdd1800456f3e0a0af7197a681e63f5bc0d65a649
    binding_hash: b28c50767e403a8082b3cb85d1c3391e62b5db53e41e47bf78ee0b8f4ca07c05
    fingerprint: 6e8475680b7e396ab1a8c92ea17c0120dd13ed72153f27f5b9271b5b7b82cdc0
    fingerprint_components:
      contract: e815d5aefc25d2c632e3af1fdd1800456f3e0a0af7197a681e63f5bc0d65a649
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
      - symbol_id: SYM-test-kibi-builtin-ts-syntactic-parse
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that the builtin TypeScript extractors, granularity candidates and coordinate enrichment parse files into a project without library declarations or import resolution, and still find names exported through a local export list.