---
title: The proof reuse check decides from committed snapshots before waiting on develop's proof
status: passing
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
    - symbol_id: SYM-test-ci-proof-reuse-decide-before-wait
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T10:51:12.537Z'
id: TEST-ci-proof-reuse-decide-before-wait
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d3b58e98d0a0a0d502aba174
    test_id: TEST-ci-proof-reuse-decide-before-wait
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T06:15:37.090Z'
    finished_at: '2026-12-23T06:15:48.326Z'
    artifact_digest: f4e70914932a39b6d881b7dc9cdef1fcaf61b89b0e6606a949e28b9f68ed977e
    contract_hash: 6af21dade8f52c701715b3c8f2e9a9c0d9273d3ca5c32b4473eaf2a656c46906
    binding_hash: 6655d19069a7f37fe6e5006fe105a91bfae60adf6980ffce06b444ebd57ea804
    fingerprint: 2cf6c0fea9921ab6e9dba71f2faa6bc941d482b0a9bd0bf49724b9af8ed88906
    fingerprint_components:
      contract: 6af21dade8f52c701715b3c8f2e9a9c0d9273d3ca5c32b4473eaf2a656c46906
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
      - symbol_id: SYM-test-ci-proof-reuse-decide-before-wait
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the reuse check's command line against real git repositories and a fake GitHub CLI: a merge whose committed snapshot differs from the proven commit's gets an execute decision with no GitHub lookup and leaves no scratch worktree, a matching tree still waits for develop's proof, and a shallow checkout fetches the proven commit first.