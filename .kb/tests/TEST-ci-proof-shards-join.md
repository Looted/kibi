---
title: The proof workflow's join refuses shards that do not add up to one full run
status: passing
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-proof-shards-join
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T11:21:29.815Z'
id: TEST-ci-proof-shards-join
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-245635df9b6140a2664d8401
    test_id: TEST-ci-proof-shards-join
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: 45f37a96bffac3513ad944ad2c2e51f408dc8335eb21aee653eec907e676d8c8
    binding_hash: e8ea85fa2547d8f06759bb5b2e02766083023abf768cddd8a64760635efcc7ef
    fingerprint: a937caa3fe91c4d45fdd8ad9625aa6e8e781cf61e8d05dd567ee415ce8ad7651
    fingerprint_components:
      contract: 45f37a96bffac3513ad944ad2c2e51f408dc8335eb21aee653eec907e676d8c8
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
      - symbol_id: SYM-test-ci-proof-shards-join
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks ci-proof-shards.ts against real git repositories: a missing, duplicated or miscounted shard, overlapping or extra tests, a test without a passed result, and a change outside the shard's own receipt files each fail the join, and accepted receipts reach the join checkout. Reads proof.yml: the shard matrix runs kibi prove --all --shard K/N and collects its output, and the proof job joins the shards before the evidence-floor gate.