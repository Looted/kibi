---
title: Code anchor of the search confidence band
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-confidence-anchor
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T10:40:48.071Z'
id: TEST-search-confidence-anchor
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b57d9485d57d86c5d89dbc4d
    test_id: TEST-search-confidence-anchor
    scope: end_to_end
    outcome: passed
    code_snapshot: 6c9a1e6ff5bbafbf78cb2c3de15b4d80f749fe403d0e09b5f2da0316122d7ed4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:04:01.223Z'
    finished_at: '2027-01-01T19:14:39.261Z'
    artifact_digest: 37ea911b782698a7af0c4204af642e2993f87b8d4cf9c1d688206622ee47651d
    contract_hash: a5b5c5ea1bc3e1c13f709af1da627778e0b1d0843c8121353fb315acef5381d0
    binding_hash: e501232ba834a99598bf2257daad932150efe73a8e083178606ac366d197cdec
    fingerprint: cfbcf3f079104e16aeb4c9ff38c9983f4f774ff07cece3960b7595cfa6ba34f3
    fingerprint_components:
      contract: a5b5c5ea1bc3e1c13f709af1da627778e0b1d0843c8121353fb315acef5381d0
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
      - symbol_id: SYM-test-search-confidence-anchor
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Matches the files a search names to the requirements implemented in them and lifts the band only for a linked leading card; a missing link lowers nothing.