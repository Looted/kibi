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
    receipt_id: PR-18d460650a6bd3036fcc229d
    test_id: TEST-core-cache-framing-and-authored-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: 5e10be69630659451deee4a896c6aecf2fe510bcc819a61841ed8b6e778568a4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T05:00:46.510Z'
    finished_at: '2026-12-24T05:00:53.945Z'
    artifact_digest: 834245a33d999c597e3a22d37b4a74bd238105032f85539b51c25a49b2a670b9
    contract_hash: ddc7faa4ded6109a661de5d61f6cb48e38bd9ebde9d3b9ce9a4eb18bcd2ff2cc
    binding_hash: 5c9a5780a50a744d8bfe87239f2d689f907b3c90eaac7aeafff3392bee6a8e07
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
