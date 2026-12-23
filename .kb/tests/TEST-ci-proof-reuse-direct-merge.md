---
title: A develop push reuses a directly merged pull request's proof only for its attested tree and snapshot
status: open
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-proof-reuse-direct-merge
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: TEST-ci-proof-reuse-direct-merge
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4d84fcb0ac1bf689ac884c00
    test_id: TEST-ci-proof-reuse-direct-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T06:15:54.126Z'
    finished_at: '2026-12-23T06:15:55.387Z'
    artifact_digest: 8058d632cb51c58cec9420244b6203b4798242808f45876310ad09c6db7c3010
    contract_hash: 38c950fc1b25aa084b1f72ca13c1d85e3b3f360c7e2253b9f1fc49ad1ba5f662
    binding_hash: f0bcaa4a6887f287b1ce13993c3582bda37251dc2cb133029dbd8c48b8d045a3
    fingerprint: 7628612f9e881258283c676ff2926367bb40adda7b4c5ddbc160b1d761b7661b
    fingerprint_components:
      contract: 38c950fc1b25aa084b1f72ca13c1d85e3b3f360c7e2253b9f1fc49ad1ba5f662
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
      - symbol_id: SYM-test-ci-proof-reuse-direct-merge
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs ci-proof-reuse.ts decide-train against real git repositories and a fake gh: a develop push that merges a pull request head reuses that pull request's proof and its report when the attested tree and snapshot equal the pushed commit's, and runs the full proof when the pull request has no unique successful run, the run or attestation does not match the merged head, the report artifact is missing, or the tree or snapshot differs; a head a train proved keeps the train path. A false pass would be a decision that reuses a proof without comparing the tree.