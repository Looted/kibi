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
    receipt_id: PR-0e3a1c1c40cb3b5999384d12
    test_id: TEST-core-cache-framing-and-authored-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: efa8f6d9c151a69d7331d25e3ff16719149f26adf06615d1bc5ab621fe9ec3fc
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T12:45:37.546Z'
    finished_at: '2027-01-01T13:00:09.809Z'
    artifact_digest: 54906674b239bd7c610c0b14bb3597702b0d9de5bb2207fe190e7c5ce0df4045
    contract_hash: ddc7faa4ded6109a661de5d61f6cb48e38bd9ebde9d3b9ce9a4eb18bcd2ff2cc
    binding_hash: 7269a3a5b807f792a3fe5179fd8dc49ebe4b4ec7c62fffacc0de8989fc0f1a26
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
