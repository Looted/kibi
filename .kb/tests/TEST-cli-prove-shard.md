---
title: kibi prove --shard deals the selection into disjoint parts and --list prints it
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
    - symbol_id: SYM-test-cli-prove-shard
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T11:21:28.965Z'
id: TEST-cli-prove-shard
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-64d599f65fb170fa3736ae51
    test_id: TEST-cli-prove-shard
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c7fb107db84cea6481f8e1b4bdd34b15ab962dc9f5992a5c9312461db51a92a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-15T04:51:06.721Z'
    finished_at: '2026-12-15T05:05:56.964Z'
    artifact_digest: 7ecf5e669e44bb9a5e48335d39e55e447b68c27f0439132a8ce7fa4bbbf0be1e
    contract_hash: b26cf40ca0ea595b83e149bec6db224bb5ce874437fd1465dd06ad214ca2b84b
    binding_hash: 0a8f16beebd50d4ad5a9acc54237ceb4263ca1c1e2ed12a8faa412ea4b88af23
    fingerprint: 15810adbd815c5d4418d144eb66bbcd9a4a111ba9f23e1ccefd4b651aa988d89
    fingerprint_components:
      contract: b26cf40ca0ea595b83e149bec6db224bb5ce874437fd1465dd06ad214ca2b84b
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
      - symbol_id: SYM-test-cli-prove-shard
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Parses K/N and refuses other values, checks for every part count from 1 to 9 that the parts are disjoint, hold every selected test and differ in size by at most one, maps --shard and --list through the CLI, and runs kibi prove --list with and without a shard without executing or ingesting anything.