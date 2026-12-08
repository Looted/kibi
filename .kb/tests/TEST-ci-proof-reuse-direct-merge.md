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
    receipt_id: PR-b567e7132feaa7773b4efc22
    test_id: TEST-ci-proof-reuse-direct-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 8bda202316ccfc9ab6c798acb3101c22b6d3d29e88e3327ede65334cde1f2d05
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T23:49:20.076Z'
    finished_at: '2026-12-08T23:49:21.015Z'
    artifact_digest: 5487aedb84ee0b8bed294685ac363b8e82a56749d1c75e45920c90961729e453
    contract_hash: 38c950fc1b25aa084b1f72ca13c1d85e3b3f360c7e2253b9f1fc49ad1ba5f662
    binding_hash: 262f1ac9d633ee1b2414944fd504e94e55725886d69ece1a0cefa8c6494a0497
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