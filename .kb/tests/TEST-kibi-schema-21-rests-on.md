---
title: The schema 21 upgrade rewrites nothing and warns that older releases drop rests_on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-schema-21-rests-on
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:28.744Z'
id: TEST-kibi-schema-21-rests-on
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-06beea37b9827089cdcc13eb
    test_id: TEST-kibi-schema-21-rests-on
    scope: end_to_end
    outcome: passed
    code_snapshot: e4e955e713480ac8ecafd1898f1808b50cf486378738d58e0a7ceb39933005e4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:21:50.407Z'
    finished_at: '2026-12-26T09:21:56.082Z'
    artifact_digest: 0f67edc21478e201ed9c8d18fa6f708c1ce675efa7ba4069f3a744da12993f4b
    contract_hash: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
    binding_hash: c02d980fbb152b082ffdcd55cc525d86cb8d6f0bc154c01e782378dec6331da6
    fingerprint: 1278ac7f58d975cb262f1b672d14fa46666ea2bc915ea0701ff147f1ed0e5fc9
    fingerprint_components:
      contract: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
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
      - symbol_id: SYM-test-kibi-schema-21-rests-on
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-schema-21-rests-on: the schema 21 note says what rests_on is for and ends with Nothing is written, it is printed after the level note in both the dry run and the apply, and the step list ends with assumptions-v21.