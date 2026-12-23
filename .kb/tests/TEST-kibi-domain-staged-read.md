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
    receipt_id: PR-ec5f2f84718fb9979a423c2e
    test_id: TEST-kibi-domain-staged-read
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T06:40:09.892Z'
    finished_at: '2026-12-23T06:47:31.439Z'
    artifact_digest: 271f1f3917f2966c1f55fd920828465bda255c1b31acf9be0aa7e20da57b8048
    contract_hash: a9c5ee2613fa0e2c5e2b2d1a756eea6b8e179c807e2050baa507b370f05dfa3f
    binding_hash: 9661309f1794fd457b21784ff836411d009019b9e4de9808bd7ab80a93503212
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