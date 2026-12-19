---
title: The proof ladder holds a domain-bound requirement to every member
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
    - symbol_id: SYM-test-kibi-proof-ladder-domain-members
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T18:17:09.766Z'
id: TEST-kibi-proof-ladder-domain-members
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0a5b1c65841238fd0132dc1f
    test_id: TEST-kibi-proof-ladder-domain-members
    scope: end_to_end
    outcome: passed
    code_snapshot: e24933e80dbc4fc0feddae9a5b7e1d38973fc2cecdac52732092dc5a36c27129
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T20:42:16.017Z'
    finished_at: '2026-12-19T20:54:01.531Z'
    artifact_digest: 8fc2ecd91f68b3f907ea01b9eb9c26b5f888838d7c66ae086316c147afc950d6
    contract_hash: e3c2e84df82396dadea647b4c437590e9bdb98a3ef82335d882423f0f85dd991
    binding_hash: d2f71afd7b869aa538b126f3bc680f4d8be9ede4a402687f08eada15e1db3958
    fingerprint: 25ca8b01bb393e4f7853b45bd91e79ea730a7f966267d07e637e9bfc4b04c183
    fingerprint_components:
      contract: e3c2e84df82396dadea647b4c437590e9bdb98a3ef82335d882423f0f85dd991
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
      - symbol_id: SYM-test-kibi-proof-ladder-domain-members
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the ladder's Prolog tests and the CLI against a project whose requirement names a code-read list: kibi coverage follows the code as it gains a member. A false pass would be a stage that compares the fact with itself instead of the code.
