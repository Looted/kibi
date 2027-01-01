---
title: 'The Kibi snow brand colour shall be #f4f8fb, by a regex proof'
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
    - symbol_id: SYM-proof-brand-snow-color
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-report-brand-tokens
    export: KIBI_BRAND.snow
  proves:
    - CLAIM-EF539C8110C52A2B
origin:
  kind: agent
  recorded_at: '2026-10-28T22:29:31.858Z'
id: TEST-proof-brand-snow-color
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff2be8a46e5d52295a2b4aed
    test_id: TEST-proof-brand-snow-color
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: ce7f9891b57deca9d269684a988135187020aaa24406891c0c4493bc4786ed65
    binding_hash: 6cfc36ab36d8d79fbf5ab3a9a35f0d9ee0440770af40714c492d47299a965219
    fingerprint: 74101730268d1e59a814047618dba17592b64ace3f2b9becc660ab777e824400
    fingerprint_components:
      contract: ce7f9891b57deca9d269684a988135187020aaa24406891c0c4493bc4786ed65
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
      - symbol_id: SYM-proof-brand-snow-color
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
      test_id: TEST-proof-brand-snow-color
      pattern:
        symbol_id: SYM-cli-report-brand-tokens
        type: string
        value: '#f4f8fb'
    certificate_digest: 05ef8365e7c029f45356647061e6bb4a57ffa77a46840bffb829e7592c823e53
    claim_bindings:
      - claim_key: CLAIM-EF539C8110C52A2B
        requirement_id: REQ-kibi-report-brand-colors
        fact_id: FACT-brand-snow-color
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: '#f4f8fb'
---
Proves that the Kibi snow brand colour shall be #f4f8fb, against the code Kibi reads at ingest.