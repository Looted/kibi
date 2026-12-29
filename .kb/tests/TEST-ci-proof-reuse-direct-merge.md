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
    receipt_id: PR-5bfdcf531e8023e7e3a9dcda
    test_id: TEST-ci-proof-reuse-direct-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 96c22ea993af97cc072a0efb9aacf75b143422149cc686d8a1fe876dcb4c8356
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T04:57:08.853Z'
    finished_at: '2026-12-29T05:05:07.497Z'
    artifact_digest: 45d089821a9402b94d4ed077209f00e39c835034e8762fe73ffb4d74930906d3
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