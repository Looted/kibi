---
title: Slice 5 bounded cache, linear socket framing, authored check snapshot, and Markdown token index suite
status: active
priority: must
tags:
  - prolog
  - engine
  - check
  - search
  - performance
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-slice5-cache-framing-and-snapshot
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-21T18:15:51.337Z'
id: TEST-slice5-core-cache-framing-and-search-indexing
type: test
verification_scope: end_to_end
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7998a3f00525d4231d26a7cf
    test_id: TEST-slice5-core-cache-framing-and-search-indexing
    scope: end_to_end
    outcome: passed
    code_snapshot: 9e617644d83c2bc5fab2556ecbf953447fca3f36138671e1ac4cdc823d83c82c
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T19:14:56.184Z'
    finished_at: '2026-12-21T19:19:49.528Z'
    artifact_digest: c605b8043ebed369d5c10ed7317e9e5c8c31b68b63ccd8cb2ce59b36eb49af71
    contract_hash: b9adcea4404803a45221e0329a92bd1c3421975265a23fd8657fe91026b63e70
    binding_hash: 0dedfbb64a21ca05baa49745daa5533f699931f92228936e023f950365db5b75
    fingerprint: e3297c21dbb4e52cd6ee296b1fc6cb8986724b68d2bf1ad26ee1153ac1fc7d40
    fingerprint_components:
      contract: b9adcea4404803a45221e0329a92bd1c3421975265a23fd8657fe91026b63e70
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
      - symbol_id: SYM-test-slice5-cache-framing-and-snapshot
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Exercises bounded LRU query caching, linear chunked socket frame reassembly, call-scoped authored KB check snapshots, and internal Markdown body search token indexing.

## Context

Provides end-to-end and module proof verification for Slice 5 performance requirements.