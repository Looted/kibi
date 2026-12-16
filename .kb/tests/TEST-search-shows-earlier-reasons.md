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
    receipt_id: PR-27a94a63f4a0dce87423ed49
    test_id: TEST-search-shows-earlier-reasons
    scope: end_to_end
    outcome: passed
    code_snapshot: 3f716e435cb1ebadf3aa47528b5fae686f6b1fec8ec830a28e7fa82615a8032a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T06:47:30.298Z'
    finished_at: '2026-12-16T06:53:52.266Z'
    artifact_digest: 3ed95f30f8face5f338f7207b71b75dbb4508b186f4128cb74482e6ac624809e
    contract_hash: d80b1a427a8d170df8ae1412532def5fb0686d042b81daff39dd979f92d0b8c7
    binding_hash: b61332eedd367a61c3331b2493659e1c4370035bea9c2d309eb6aed513916aa0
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
