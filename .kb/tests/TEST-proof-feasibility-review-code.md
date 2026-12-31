---
title: The unknown scenario feasibility review code shall be review_scenario_feasibility_unknown, by a regex proof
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
    - symbol_id: SYM-proof-feasibility-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-SCENARIO_FEASIBILITY_REVIEW_CODE
  proves:
    - CLAIM-32019240AFC60906
origin:
  kind: agent
  recorded_at: '2026-10-28T20:28:06.023Z'
id: TEST-proof-feasibility-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-aa88b1a1838b402994f6b4d2
    test_id: TEST-proof-feasibility-review-code
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 9b1137ba89a1a728c4b7e8fa39c8c893bda6d1af0e27790f5901b1704dffd602
    binding_hash: e627a921a59f6443e5b27c78f6363aa3a08b7e41cba8e9fe0fcf83de43b6bd83
    fingerprint: eb1649293448b2ecf0c48f0e2e5f594bb9261e9122381ede7c47cbbd4b308a36
    fingerprint_components:
      contract: 9b1137ba89a1a728c4b7e8fa39c8c893bda6d1af0e27790f5901b1704dffd602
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
      - symbol_id: SYM-proof-feasibility-review-code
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
      test_id: TEST-proof-feasibility-review-code
      pattern:
        symbol_id: SYM-schema6-check-actions-SCENARIO_FEASIBILITY_REVIEW_CODE
        type: string
        value: review_scenario_feasibility_unknown
    certificate_digest: 025c6fb8d24a1a472c1769b0fe7d2ba974e028a6995694b8baef9678c5f0c0ea
    claim_bindings:
      - claim_key: CLAIM-32019240AFC60906
        requirement_id: REQ-kibi-lifecycle-review-actions
        fact_id: FACT-feasibility-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review_scenario_feasibility_unknown
---
Proves that the unknown scenario feasibility review code shall be review_scenario_feasibility_unknown, against the code Kibi reads at ingest.