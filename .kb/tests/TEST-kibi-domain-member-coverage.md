---
title: A requirement that names a code-read domain must cover every member
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - proof
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-domain-member-coverage
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T14:52:06.388Z'
id: TEST-kibi-domain-member-coverage
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-eb849078e29e1c8bbfbed03f
    test_id: TEST-kibi-domain-member-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:36.196Z'
    finished_at: '2026-12-30T04:59:35.485Z'
    artifact_digest: b943924f4c374d434723716389f26b112c5ccee8922a09da65f2879c18b89854
    contract_hash: cb72a145cf931abf714e3779b2c401f0c1ac9b9ca619c656544b099fc4e31a9d
    binding_hash: 98bad0ae2c8b61097a3004d355231da4f86b0521418fee4cc03dfb538028f2a4
    fingerprint: d07db41a8dac3badaf0f08aec2ed12914130b4bf6e6a95cfceee0b262480f5b8
    fingerprint_components:
      contract: cb72a145cf931abf714e3779b2c401f0c1ac9b9ca619c656544b099fc4e31a9d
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
      - symbol_id: SYM-test-kibi-domain-member-coverage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the CLI against a project whose requirement names a code-read list of notifier channels: kibi check, kibi check --staged and the proof witnesses follow the list as the code gains and drops a member. A false pass would be a check that compares the fact with itself instead of the code, or one that ignores a member no test witnessed.
