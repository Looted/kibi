---
title: The delivered status migration code shall be req_status_delivered_map, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-delivered-map-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-REQ_STATUS_DELIVERED_MAP_CODE
  proves:
    - CLAIM-1AF42E148EEE9D9C
origin:
  kind: agent
  recorded_at: '2026-10-28T17:42:58.574Z'
id: TEST-proof-delivered-map-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-98b116afa8cfef6b37564e3f
    test_id: TEST-proof-delivered-map-code
    scope: unit
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:36:09.770Z'
    finished_at: '2027-01-01T11:40:32.626Z'
    artifact_digest: d8454a9ed365a2881b4ef87fa629ff5c92bc99e4c70c261373abb34a0c560378
    contract_hash: 4045f5307f95bb77873612a3a6e642389da5a76221ab35ae7ca9a2f510b5fc10
    binding_hash: 35ce2b1fa4e8e0b4994128fea2ee2d3ee0638c41f5406a6814d1bbc322185c56
    fingerprint: 5e92ac2123f74850aea8a4988c23d136d3b40d4f7d932f67d6340e9d909e97de
    fingerprint_components:
      contract: 4045f5307f95bb77873612a3a6e642389da5a76221ab35ae7ca9a2f510b5fc10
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
      - symbol_id: SYM-proof-delivered-map-code
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-delivered-map-code
      pattern:
        symbol_id: SYM-schema6-REQ_STATUS_DELIVERED_MAP_CODE
        type: string
        value: req_status_delivered_map
    certificate_digest: 869aa4cdb60153ee0b659a653e0c4a3b143a829de36e7e4d88eb663bc907260f
    claim_bindings:
      - claim_key: CLAIM-1AF42E148EEE9D9C
        requirement_id: REQ-cli-migration-action-codes
        fact_id: FACT-delivered-map-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: req_status_delivered_map
---
Proves that the delivered status migration code shall be req_status_delivered_map, against the code Kibi reads at ingest.