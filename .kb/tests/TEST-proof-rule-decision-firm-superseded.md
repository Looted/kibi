---
title: A superseded firm decision shall be reported as decision-firm-superseded, by a regex proof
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
    - symbol_id: SYM-proof-rule-decision-firm-superseded
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-decision-firmness-firm-superseded-rule
  proves:
    - CLAIM-CC13364AF3CAE168
origin:
  kind: agent
  recorded_at: '2026-10-29T16:39:13.262Z'
id: TEST-proof-rule-decision-firm-superseded
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-93152d8f2be08f2d9f7fd240
    test_id: TEST-proof-rule-decision-firm-superseded
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 27bf7172f0493e755a93d30966ca161646b5dab5e445ef033bc3693d02348206
    binding_hash: 253ea88176f8061254b6103144d76fee54d276ac1359777250d83721983d7534
    fingerprint: 11d3940a48b97ec1f45fe423c4fbab21806883fbf273755bf7a9b7174e5b126c
    fingerprint_components:
      contract: 27bf7172f0493e755a93d30966ca161646b5dab5e445ef033bc3693d02348206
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
      - symbol_id: SYM-proof-rule-decision-firm-superseded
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
      test_id: TEST-proof-rule-decision-firm-superseded
      pattern:
        symbol_id: SYM-decision-firmness-firm-superseded-rule
        type: string
        value: decision-firm-superseded
    certificate_digest: 80c6ab893d06c748f4512ab61f71ecc978b83f743a234d0f1b8f43d2e4fda6f3
    claim_bindings:
      - claim_key: CLAIM-CC13364AF3CAE168
        requirement_id: REQ-kb-decision-firmness-rule-names
        fact_id: FACT-rule-decision-firm-superseded
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: decision-firm-superseded
---
Proves that a superseded firm decision shall be reported as decision-firm-superseded, against the code Kibi reads at ingest.