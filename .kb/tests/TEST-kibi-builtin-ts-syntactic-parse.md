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
    receipt_id: PR-91a880158ce9acb8f5479056
    test_id: TEST-kibi-builtin-ts-syntactic-parse
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:52.599Z'
    finished_at: '2026-12-30T03:00:57.462Z'
    artifact_digest: 08c643936baedb961b29932a17c278c1817fdfc346046d0f0895f4596c7de782
    contract_hash: e815d5aefc25d2c632e3af1fdd1800456f3e0a0af7197a681e63f5bc0d65a649
    binding_hash: 99f4830f07d3f9f42c2136e90ed24bb82cfca28b41773a55c16bf75e42d67073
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