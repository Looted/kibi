---
title: The close superseded requirements action id shall be close-superseded-requirements, by a regex proof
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
    - symbol_id: SYM-proof-close-superseded-action
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-CLOSE_SUPERSEDED_REQUIREMENTS_ACTION_ID
  proves:
    - CLAIM-A828DCDEB8EF98C8
origin:
  kind: agent
  recorded_at: '2026-10-28T20:26:23.839Z'
id: TEST-proof-close-superseded-action
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9202a7db6cb832407927c965
    test_id: TEST-proof-close-superseded-action
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: f81c1ea4db1fd9f9f1765127479b3b0bbbe96ecc8828e1f53845e37560462b27
    binding_hash: 23db6ce07c9a57d9481d9ca6efaf65b311d8fca7e6c8d89d09494ace57441602
    fingerprint: 91eb65c2d0fa0d24872e6fc21f5246b3e5b1db6c775c31f3dfc14a84549d0337
    fingerprint_components:
      contract: f81c1ea4db1fd9f9f1765127479b3b0bbbe96ecc8828e1f53845e37560462b27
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
      - symbol_id: SYM-proof-close-superseded-action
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
      test_id: TEST-proof-close-superseded-action
      pattern:
        symbol_id: SYM-schema6-check-actions-CLOSE_SUPERSEDED_REQUIREMENTS_ACTION_ID
        type: string
        value: close-superseded-requirements
    certificate_digest: fef6b5c7f195013394e700f4bb6926e9731a1def6d9846eb18066f2927ba4dff
    claim_bindings:
      - claim_key: CLAIM-A828DCDEB8EF98C8
        requirement_id: REQ-kibi-lifecycle-review-actions
        fact_id: FACT-close-superseded-action
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: close-superseded-requirements
---
Proves that the close superseded requirements action id shall be close-superseded-requirements, against the code Kibi reads at ingest.