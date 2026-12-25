---
title: The requirement status vocabulary map code shall be req_status_vocabulary_map, by a regex proof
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
    - symbol_id: SYM-proof-status-vocabulary-map-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-REQ_STATUS_VOCABULARY_MAP_CODE
  proves:
    - CLAIM-A0D1F4B5D1074C78
origin:
  kind: agent
  recorded_at: '2026-10-28T18:50:07.515Z'
id: TEST-proof-status-vocabulary-map-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-47301f0b12f1e356ac8b7db7
    test_id: TEST-proof-status-vocabulary-map-code
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 76018c6059079f5bbad1d6bd83a7a708daa0b7efe430d3606578bafbe4d95a4c
    binding_hash: c8a3661f2ff4a969ff78928c33dc3a1dd7d7e12f6b8b9cc569ef2b52525da2b6
    fingerprint: 3b09cf65f91d5e1d3eb29cbfa6c26152613ca568d31e3cb476abb655c8efad46
    fingerprint_components:
      contract: 76018c6059079f5bbad1d6bd83a7a708daa0b7efe430d3606578bafbe4d95a4c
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
      - symbol_id: SYM-proof-status-vocabulary-map-code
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
      test_id: TEST-proof-status-vocabulary-map-code
      pattern:
        symbol_id: SYM-schema6-REQ_STATUS_VOCABULARY_MAP_CODE
        type: string
        value: req_status_vocabulary_map
    certificate_digest: a04701fc3bd3ecc66e461acf7dd0aa306d6b21765d8de7dc6214166b5ac51184
    claim_bindings:
      - claim_key: CLAIM-A0D1F4B5D1074C78
        requirement_id: REQ-cli-schema-migration-codes
        fact_id: FACT-status-vocabulary-map-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: req_status_vocabulary_map
---
Proves that the requirement status vocabulary map code shall be req_status_vocabulary_map, against the code Kibi reads at ingest.