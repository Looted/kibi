---
title: kb_upsert reason note tests
status: passing
priority: must
tags:
  - upsert
  - rationale
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T14:58:14.721Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-reason-notes
      target: default
  success_policy: all_required_first_attempt
id: TEST-upsert-reason-notes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6f40075c0f6e9a954ee88e4c
    test_id: TEST-upsert-reason-notes
    scope: end_to_end
    outcome: passed
    code_snapshot: 988eff4e182e06ab9da2fbd932e9f238d5b522ce5eb63ebce6c2374665bc814d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T13:03:44.310Z'
    finished_at: '2026-12-19T13:39:33.816Z'
    artifact_digest: c155d64b3c46545234f96d0aa352e0dfb886cb4d8d080bb05d4193b58ac7b8f3
    contract_hash: 45143b7c3917b7ec1b60f6e4833e2dc3fb8f0d166325ac6c39c81cf1ea5279d1
    binding_hash: 460107f703a5e89e067b1c9e2ea6f36fda12a94356e6790217a92c3f1033c6f4
    fingerprint: 2190f3c944f55e1d735d5ea8b84c75b0771e0a8471aa960bd656b626151948e0
    fingerprint_components:
      contract: 45143b7c3917b7ec1b60f6e4833e2dc3fb8f0d166325ac6c39c81cf1ea5279d1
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
      - symbol_id: SYM-test-upsert-reason-notes
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi upsert through the built CLI on a workspace with an agent-authored requirement that records no reason and one that records a rationale, each grounded on a client quota fact (packages/cli/tests/consumer/upsert-reason-note.test.ts). It checks the note on a new requirement with and without a rationale, on a new requirement whose Context section names who asked and says Reason not stated, on an update that keeps or changes the statement, on a value change under each requirement, and that an unchanged value gets no note.

A false pass would be a fixture whose requirements all record a reason, or a fact write that never changes the value, so neither note is ever produced.
