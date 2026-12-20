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
    receipt_id: PR-b97adb1ffd52703ce03951c9
    test_id: TEST-ci-proof-reuse-direct-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: f824a906afb4f6da1c96766eaa652aada7cb4513e138317a4a1873187e189e53
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-20T04:45:29.272Z'
    finished_at: '2026-12-20T04:47:13.787Z'
    artifact_digest: 741f0b33c7cbff97aa7af84a4d68745894a8f73f8cd986e6572a236e263c5325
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