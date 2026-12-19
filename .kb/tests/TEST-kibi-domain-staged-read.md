---
title: The commit gate reads what a domain loads from the staged index
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - proof
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-domain-staged-read
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-19T17:00:15.319Z'
id: TEST-kibi-domain-staged-read
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4d413b20a28456d66fdd9ead
    test_id: TEST-kibi-domain-staged-read
    scope: end_to_end
    outcome: passed
    code_snapshot: c5a5fe25d50f08a0c1873462557552ab6f9e2710087094402f9a162b3bc7d78b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T17:52:04.845Z'
    finished_at: '2026-12-19T17:54:04.552Z'
    artifact_digest: 8031011ab0e2db71b25f3016e1654c75205129bccef04657b0afa0d844c4b01a
    contract_hash: a9c5ee2613fa0e2c5e2b2d1a756eea6b8e179c807e2050baa507b370f05dfa3f
    binding_hash: 2c9462535507b7868007d2ef1bc1c29fa5f37bcea95ea8a54ce64709950c4ffa
    fingerprint: c843eaf4556005a0bd7ebc724466ca4457505079c6619ffef9b0765e0e5fe783
    fingerprint_components:
      contract: a9c5ee2613fa0e2c5e2b2d1a756eea6b8e179c807e2050baa507b370f05dfa3f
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
      - symbol_id: SYM-test-kibi-domain-staged-read
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the built CLI's staged check over a repository whose domain loads its members through a tsconfig alias, a workspace package linked under node_modules, a Python package in another directory, a tracked symlinked directory and a load that cannot be resolved, and over a repository whose tree does not fit one listing buffer; it also runs the resolver and the staged tree in process. A comment-only edit of the loaded file must pass and a member added there must be refused. A false pass would be a gate that reads the working tree or only the domain's own directory.