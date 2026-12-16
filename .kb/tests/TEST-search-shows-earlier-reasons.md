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
    receipt_id: PR-03e0de43eb1b255ce251a6ce
    test_id: TEST-search-shows-earlier-reasons
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c7946857b0b826a73484378403933ee72bf5b36a8fada1d24756e644546d189
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T09:55:37.480Z'
    finished_at: '2026-12-16T10:00:42.151Z'
    artifact_digest: c0e185f2e71b83c3beeb1df34be0753eb1c9fbee95b2814c4495f1a4855d5a98
    contract_hash: d80b1a427a8d170df8ae1412532def5fb0686d042b81daff39dd979f92d0b8c7
    binding_hash: f99dd270a1ec9246a639a34666c7a4fd7c5648a622eaabbff7f22abe61a321b2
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
