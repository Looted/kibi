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
    receipt_id: PR-584578fb4f1d863dc4dab0bc
    test_id: TEST-kibi-domain-member-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 237d8726067b8b133c74bebe8c5880b5b7c34e577bfd6fe5cf6538dbe09070a3
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T04:06:42.355Z'
    finished_at: '2026-12-22T04:13:05.987Z'
    artifact_digest: c1b8dbf15e1c8491420e9f86d6b6af6cf6a673d32a5a10ce9f684d90e87ce8e1
    contract_hash: cb72a145cf931abf714e3779b2c401f0c1ac9b9ca619c656544b099fc4e31a9d
    binding_hash: 50f131c8ab48dc64581f2ac6a2b07b00010e48990b29555a39f85e16760b268b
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
