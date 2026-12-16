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
    receipt_id: PR-6d2ee50f176b2c0d47c89d87
    test_id: TEST-search-shows-earlier-reasons
    scope: end_to_end
    outcome: passed
    code_snapshot: 47147d3de271f6c574addfe020a6b6bc6f953b4dbddc8ee0da8149bc73071c1f
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T20:48:30.351Z'
    finished_at: '2026-12-16T21:11:38.204Z'
    artifact_digest: a2d0d011aa0bb2487dd097b1516605c18a759277dd44c72ff209401e113b9584
    contract_hash: d80b1a427a8d170df8ae1412532def5fb0686d042b81daff39dd979f92d0b8c7
    binding_hash: ff65721ed0e4b30a7208bd2fb31f7547571a0add477c8eb656990500fa2341d1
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
