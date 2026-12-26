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
    receipt_id: PR-8c853775b58b6b9f5cf09065
    test_id: TEST-mutation-lane-job-partition
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: c8710dc45ab260853dad9298886fc5d0ab6f3ebd2e0d773d7c359d0abe453dd7
    binding_hash: e7c0c637bad99acbb69823ae9c0a33940d74a990fc874535d67ad6f7c76972ab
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
