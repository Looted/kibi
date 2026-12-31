---
title: Search and query show the reasons of what a requirement replaced
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - reason
  - search
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-shows-earlier-reasons
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:30.908Z'
id: TEST-search-shows-earlier-reasons
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-39a156baa26419c205c49a0d
    test_id: TEST-search-shows-earlier-reasons
    scope: end_to_end
    outcome: passed
    code_snapshot: f265d96c713e2c31842f9db0c4d1412d6ff69063a506e3d5d3ddeefc50b87902
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T17:25:58.514Z'
    finished_at: '2026-12-31T18:45:04.452Z'
    artifact_digest: 9126fca4cedbe5e79b33af96fa39264e28a3bf8b1c68ab1f969f8434a3f4ad04
    contract_hash: d80b1a427a8d170df8ae1412532def5fb0686d042b81daff39dd979f92d0b8c7
    binding_hash: 82084c36b1158074a08afe2e1f57e47523cb460c8920f7bd92bddde846613414
    fingerprint: f8eef957a0cac05bd2851b440aa72a31c0ebf2c400346ddb3aea0d644adfc337
    fingerprint_components:
      contract: d80b1a427a8d170df8ae1412532def5fb0686d042b81daff39dd979f92d0b8c7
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
      - symbol_id: SYM-test-search-shows-earlier-reasons
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-shows-earlier-reasons: kb_search and kb_query rows for a requirement that supersedes another carry the earlier reasons, with reason not recorded for a record without one.
