---
title: The signoff label of the scenario gate shall be no scenario yet, by a regex proof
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
    - symbol_id: SYM-proof-signoff-gate-scenario-label
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-gate-labels
    export: SIGNOFF_GATE_LABELS.scenario
  proves:
    - CLAIM-E35356B617F26B36
origin:
  kind: agent
  recorded_at: '2026-10-28T22:22:40.309Z'
id: TEST-proof-signoff-gate-scenario-label
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-229a0f3cc4e633c799e457e1
    test_id: TEST-proof-signoff-gate-scenario-label
    scope: unit
    outcome: passed
    code_snapshot: c2b6ff0f0ce3cb8f2aaecfe73b1afd8eed5d80bd5dce55798d0f279ef899de6f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T22:58:50.715Z'
    finished_at: '2027-01-01T00:31:56.894Z'
    artifact_digest: 4afecf9c15731638f0e2f4141c2117dc5fcc8271fec6648dca30acc08b6251c9
    contract_hash: fc4b25417ee49101958ff8995fac7b61b0219e535810855db3ab4818eba35503
    binding_hash: 333b1600db76e0fb719c8d125af29ef821dd6900e8ebdbe2f05b7c2b5004655b
    fingerprint: af08c52b2169fc3331a4526398ae9d0919fec0f74df79b6c63c78b18c4fc6bf7
    fingerprint_components:
      contract: fc4b25417ee49101958ff8995fac7b61b0219e535810855db3ab4818eba35503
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
      - symbol_id: SYM-proof-signoff-gate-scenario-label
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
      test_id: TEST-proof-signoff-gate-scenario-label
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-gate-labels
        type: string
        value: no scenario yet
    certificate_digest: 1159e49e2474505b98fcef6a813908219300332e2a779204f0d3ba471c3e08f2
    claim_bindings:
      - claim_key: CLAIM-E35356B617F26B36
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-gate-scenario-label
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: no scenario yet
---
Proves that the signoff label of the scenario gate shall be no scenario yet, against the code Kibi reads at ingest.