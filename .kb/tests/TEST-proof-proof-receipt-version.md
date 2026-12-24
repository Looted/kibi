---
title: The proof receipt version shall be kibi.proof-receipt.v2, by a regex proof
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
    - symbol_id: SYM-proof-proof-receipt-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-proof-receipt-version
  proves:
    - CLAIM-3F7C7D6130772E14
origin:
  kind: agent
  recorded_at: '2026-10-28T10:54:30.323Z'
id: TEST-proof-proof-receipt-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ca547eb9770da1a4103ba4e3
    test_id: TEST-proof-proof-receipt-version
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: bbdd99b8fb4f254255ea8de7da39927028bdd61e35b06ffeabb668c76efb51f5
    binding_hash: f6e5c01785a6f8ab13036956b3427a28d6633af55ba1227873688737d580d323
    fingerprint: 470263deeb5e38c0666a782b990da25469d3df2380d822adfd30b22d12d49f0b
    fingerprint_components:
      contract: bbdd99b8fb4f254255ea8de7da39927028bdd61e35b06ffeabb668c76efb51f5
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
      - symbol_id: SYM-proof-proof-receipt-version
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
      test_id: TEST-proof-proof-receipt-version
      pattern:
        symbol_id: SYM-proof-receipt-version
        type: string
        value: kibi.proof-receipt.v2
    certificate_digest: f5433cce8dd428d8114bebad965c52d7782b2ced3b054636da20388b31f2d7db
    claim_bindings:
      - claim_key: CLAIM-3F7C7D6130772E14
        requirement_id: REQ-kibi-proof-protocol-versions
        fact_id: FACT-proof-receipt-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.proof-receipt.v2
---
Proves that the proof receipt version shall be kibi.proof-receipt.v2, against the code Kibi reads at ingest.