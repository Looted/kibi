---
title: The rederive with dropped grounding code shall be semantic_inventory_rederive_drop_grounding, by a regex proof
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
    - symbol_id: SYM-proof-rederive-drop-grounding-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-SEMANTIC_INVENTORY_REDERIVE_DROP_GROUNDING_CODE
  proves:
    - CLAIM-D37EB3FBA38FA2D5
origin:
  kind: agent
  recorded_at: '2026-10-28T20:32:07.945Z'
id: TEST-proof-rederive-drop-grounding-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-badc04decf7a053b6fa6bbe1
    test_id: TEST-proof-rederive-drop-grounding-code
    scope: unit
    outcome: passed
    code_snapshot: 39c10a59f1064ae4cb6e0b9b29aba252c44bb204d3bf57ec60546da8b5ce083e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:00:27.710Z'
    finished_at: '2027-01-02T02:08:51.070Z'
    artifact_digest: 413c830e2f6cb618f8e91146363dbd338dcdf725d06fa8c06edcaf30138fb4b2
    contract_hash: eeb75be579f09d7da080d253280d2805d6f6094ce5f16012a771b009f0aebf64
    binding_hash: 685b24292134271880ab39d5cb275e7514ee92de88fb8a714b7529f085062917
    fingerprint: 03e0308b3fa0c1408446fc8a1f9b191801eab7c939e6beb007d8c7054b0dd02d
    fingerprint_components:
      contract: eeb75be579f09d7da080d253280d2805d6f6094ce5f16012a771b009f0aebf64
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
      - symbol_id: SYM-proof-rederive-drop-grounding-code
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
      test_id: TEST-proof-rederive-drop-grounding-code
      pattern:
        symbol_id: SYM-schema6-SEMANTIC_INVENTORY_REDERIVE_DROP_GROUNDING_CODE
        type: string
        value: semantic_inventory_rederive_drop_grounding
    certificate_digest: 5e66a5359b42529aad48f26cb1a78093d9cc7169f5e0389e57764490afb53e97
    claim_bindings:
      - claim_key: CLAIM-D37EB3FBA38FA2D5
        requirement_id: REQ-cli-migration-context-codes
        fact_id: FACT-rederive-drop-grounding-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: semantic_inventory_rederive_drop_grounding
---
Proves that the rederive with dropped grounding code shall be semantic_inventory_rederive_drop_grounding, against the code Kibi reads at ingest.