---
title: Bounded query cache, chunked frame reassembly, authored check snapshot and typed ranking pool suite
status: active
priority: must
tags:
  - prolog
  - engine
  - check
  - search
  - performance
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-22T21:31:06.639Z'
id: TEST-core-cache-framing-and-authored-snapshot
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cache-framing-and-snapshot
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a5d8c7ef361fcc5e21340e6c
    test_id: TEST-core-cache-framing-and-authored-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: 32aa242f17c1a56fc337c04365ad6e34fac70e153a890648fb8a9c3e25415154
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T15:50:32.497Z'
    finished_at: '2026-12-28T16:26:51.266Z'
    artifact_digest: 760e287419c2217da4dd9797eb10d23bf1ebbb956cf18cd9d986e5b7803f82ae
    contract_hash: ddc7faa4ded6109a661de5d61f6cb48e38bd9ebde9d3b9ce9a4eb18bcd2ff2cc
    binding_hash: faeee2d5c7a578b326200b536ee8ffbe9e8c4bf13dffb5683d75c73be1e66111
    fingerprint: 900bea5e827905bb7b8ffcf9160ed538061e7092baec3932a3441880718f84d9
    fingerprint_components:
      contract: ddc7faa4ded6109a661de5d61f6cb48e38bd9ebde9d3b9ce9a4eb18bcd2ff2cc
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
      - symbol_id: SYM-test-cache-framing-and-snapshot
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Exercises bounded LRU query caching, chunked socket frame reassembly, the call-scoped authored KB check snapshot, and the typed search ranking pool.
