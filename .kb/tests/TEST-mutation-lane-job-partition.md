---
title: 'Mutation lane job partition: each unit in one job, each with its own tests'
status: passing
tags:
  - ci
  - mutation
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mutation-workflow-contract
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-20T06:31:49.441Z'
id: TEST-mutation-lane-job-partition
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-631f175c14d13b65f2bc525f
    test_id: TEST-mutation-lane-job-partition
    scope: end_to_end
    outcome: passed
    code_snapshot: 44386316e3e6e4c0a76ad81d7d24cc85c07c815d4300b2a751b7fc4eb4018669
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T13:42:27.771Z'
    finished_at: '2026-12-30T13:42:28.146Z'
    artifact_digest: 4d753a364a088ccfe6078cb0961a8c706d8aa6136d7e0d456e9b08fe7330121f
    contract_hash: c8710dc45ab260853dad9298886fc5d0ab6f3ebd2e0d773d7c359d0abe453dd7
    binding_hash: 499bf035b30d53edbe8ee006c621b615a0192d034af488372786312c9cfa74d6
    fingerprint: d6f4da7d5614adb4b6cebf2e93e0996c67f062274041224caf1c3ac2df48587a
    fingerprint_components:
      contract: c8710dc45ab260853dad9298886fc5d0ab6f3ebd2e0d773d7c359d0abe453dd7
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
      - symbol_id: SYM-test-mutation-workflow-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`scripts/tests/mutation-workflow-contract.test.ts` checks that the groups listed in `MUTATION_SHARDS` plus the last job mutate every unit of the gate exactly once, that a split package is mutated file by file and loses no source file, that a job runs only the tests of its own units (a source file of a split package runs the tests of every whole package), and that the workflow matrix names one job per shard. A false pass would need a unit to be listed in a job and dropped from `mutationUnits()` at once.
