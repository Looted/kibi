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
    receipt_id: PR-94c6a7d6bee6fff7f83659e6
    test_id: TEST-kibi-domain-staged-read
    scope: end_to_end
    outcome: passed
    code_snapshot: 0d674a16c730c70013060e06f1f5ba9c432349daf665c1963dbdac092cbcf7d1
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T23:09:22.934Z'
    finished_at: '2026-12-19T23:24:05.622Z'
    artifact_digest: 408a454dae97c4b92d79b2f216d0a4a89a23d1e05a38ecb636e1796721e7ab34
    contract_hash: a9c5ee2613fa0e2c5e2b2d1a756eea6b8e179c807e2050baa507b370f05dfa3f
    binding_hash: 5930e856518050cfc8abc223b901b5e5409806dae830f5033929729b99895dd2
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