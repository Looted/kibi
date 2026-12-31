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
    receipt_id: PR-d2967485ac9406aced8d1a44
    test_id: TEST-search-confidence-anchor
    scope: end_to_end
    outcome: passed
    code_snapshot: 6caf5f205ab7fb9522d3cf982c0450f212e495c40c49abecc5bafcd9280b7055
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T11:51:29.764Z'
    finished_at: '2026-12-31T11:51:29.840Z'
    artifact_digest: 6fe52b6d645374a603c07669fe5f10ddea47db53aa12b9cb072ea53134b1e4e5
    contract_hash: a5b5c5ea1bc3e1c13f709af1da627778e0b1d0843c8121353fb315acef5381d0
    binding_hash: 17da2d2c2696dd71f2e42c2443a18fe08760b10b7b38c039847c42fe75393ee7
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