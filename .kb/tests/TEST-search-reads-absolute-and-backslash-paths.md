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
    receipt_id: PR-8fa4d2fb55ebfe6b779c2468
    test_id: TEST-search-reads-absolute-and-backslash-paths
    scope: end_to_end
    outcome: passed
    code_snapshot: d7b5e57d49257925062c65c16001f4347a9bb3e737b7e930ca9aae47ca66e945
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T08:29:59.630Z'
    finished_at: '2026-12-19T08:29:59.961Z'
    artifact_digest: f2fa5a11cde34aa81e8700fd412398f2393af2c7f6add303796cd73206ecc16e
    contract_hash: 174344cc5442015e5bd571f2502368d7fb30e4932dafc1db1364ca4edc6386cb
    binding_hash: 17a12edda3a5ea00c0aa3fc8648bbcd06695410c753f6e0faa444946f16a5d9d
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