---
title: Confidence band computation tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-confidence-bands
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T18:18:16.785Z'
id: TEST-search-confidence-bands
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6185089e0c42d262363c126e
    test_id: TEST-search-confidence-bands
    scope: end_to_end
    outcome: passed
    code_snapshot: 95cf0ae8ed48a0ee9f562e34fa6741a5d9486ac236fdc198a0a6dfae99f3954b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T09:51:05.185Z'
    finished_at: '2027-01-01T09:51:11.859Z'
    artifact_digest: d8d18164b85fb5c18b38b883318ece2826beb9215153978744fda53ff8972f27
    contract_hash: 9987987eadcbdb2f323a41fed9a144979c00de33e76fe18552e22f41ff1d9a1d
    binding_hash: cdebc636ff1c2a51750ae7290cdc9f8c055e5c2adfba8b0a647f06e3a9eb2e62
    fingerprint: ad75d95f698a2362267f69d2d00644fa320c3f28887fdc3280094e2b0d0643f6
    fingerprint_components:
      contract: 9987987eadcbdb2f323a41fed9a144979c00de33e76fe18552e22f41ff1d9a1d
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
      - symbol_id: SYM-test-search-confidence-bands
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Reads the fitted band parameters and computes the confidence band from null scores: an unreadable file gives no parameters. The null scores come from requirement titles asked against requirements of other areas, never their own, and the background job keeps the best score of each.