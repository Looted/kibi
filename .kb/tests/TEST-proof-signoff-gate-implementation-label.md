---
title: The signoff label of the implementation gate shall be no owning code yet, by a regex proof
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
    - symbol_id: SYM-proof-signoff-gate-implementation-label
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-gate-labels
    export: SIGNOFF_GATE_LABELS.implementation
  proves:
    - CLAIM-55563572F4FF1450
origin:
  kind: agent
  recorded_at: '2026-10-28T22:22:59.133Z'
id: TEST-proof-signoff-gate-implementation-label
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8f44838e60d3e4c1223db7f0
    test_id: TEST-proof-signoff-gate-implementation-label
    scope: unit
    outcome: passed
    code_snapshot: 04e8dd8348d725cd5f38ab63137378192a417b6cf97ff7c204416e0f09513c07
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T08:19:54.496Z'
    finished_at: '2026-12-28T08:39:22.399Z'
    artifact_digest: 76cfff9b53e7e4c2b6e0a0315dc50e299263668ca12171f70bfb86ca923eec85
    contract_hash: 9c1ca45aacce30167a9bb898bde1053dd18e46049b49f0f0255e18b59ec46af6
    binding_hash: dbe56bbbd5ee69e39f0ea34bdb47c0785989f1d5ce69cafc0fd62cecd0602ef9
    fingerprint: 22322f0c49a1599cb5aa94651a436044e921f1256d8909f4a426b63eb396f31d
    fingerprint_components:
      contract: 9c1ca45aacce30167a9bb898bde1053dd18e46049b49f0f0255e18b59ec46af6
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
      - symbol_id: SYM-proof-signoff-gate-implementation-label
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
      test_id: TEST-proof-signoff-gate-implementation-label
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-gate-labels
        type: string
        value: no owning code yet
    certificate_digest: 4b34beb4bcbcf3c0be6bd8a38c641bb9f9d37be0db1b20ac63f3e4b3f1d94a99
    claim_bindings:
      - claim_key: CLAIM-55563572F4FF1450
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-gate-implementation-label
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: no owning code yet
---
Proves that the signoff label of the implementation gate shall be no owning code yet, against the code Kibi reads at ingest.