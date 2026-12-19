---
title: kb_search reads a file named by absolute or backslash path as the repository file
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-intent-aware-source-discovery
      target: default
    - symbol_id: SYM-test-kb-search-anchors-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:05:50.054Z'
id: TEST-search-reads-absolute-and-backslash-paths
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-04b83450836b84c642464b73
    test_id: TEST-search-reads-absolute-and-backslash-paths
    scope: end_to_end
    outcome: passed
    code_snapshot: 45cefbfaa8b46eb25879b7b2a83d02ea994d6c702e42db065a87f920e065f775
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T22:53:04.073Z'
    finished_at: '2026-12-18T22:53:04.409Z'
    artifact_digest: 86e1ffbee459ec61854611621b847044c00d0bcbecb52a7d0683a2a3306531b5
    contract_hash: 174344cc5442015e5bd571f2502368d7fb30e4932dafc1db1364ca4edc6386cb
    binding_hash: 8f88b156f8f077701facd446067a7d6c9d2bb03cc7871b9dee22d237b99923d5
    fingerprint: 6fbdafcecc190f7ec6ad775ef1a9bd144360d855c31119eef4ffe8eaad1aa11d
    fingerprint_components:
      contract: 174344cc5442015e5bd571f2502368d7fb30e4932dafc1db1364ca4edc6386cb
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
      - symbol_id: SYM-test-kibi-intent-aware-source-discovery
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kb-search-anchors-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that absolute and backslash file paths in a question give the same results as the relative path.