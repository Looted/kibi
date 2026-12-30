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
    receipt_id: PR-9fffdb34ebbf12963f3d43da
    test_id: TEST-core-cache-framing-and-authored-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:50.490Z'
    finished_at: '2026-12-30T03:04:44.379Z'
    artifact_digest: cd74d225c0654d16e67b51e4739c2f141d56324c806c6c00ae4f4e8f49741a21
    contract_hash: ddc7faa4ded6109a661de5d61f6cb48e38bd9ebde9d3b9ce9a4eb18bcd2ff2cc
    binding_hash: 428e92f700850eac737777fe63f82e36cbe507d1b1bc656d56f4dffd3bf8c5b5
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
