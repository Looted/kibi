---
title: 'The Kibi deep carbon brand colour shall be #111318, by a regex proof'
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
    - symbol_id: SYM-proof-brand-deepcarbon-color
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-report-brand-tokens
    export: KIBI_BRAND.deepCarbon
  proves:
    - CLAIM-293B472E51239938
origin:
  kind: agent
  recorded_at: '2026-10-28T22:28:26.761Z'
id: TEST-proof-brand-deepcarbon-color
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cbc1bd3d09392b3ec98ebfc5
    test_id: TEST-proof-brand-deepcarbon-color
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 6d8350fd9380ac809ba61140cc8b4348f125da52c1412be822efe0450ea9c0ac
    binding_hash: 8bda78524dba33e4be1f05f7095f0e97e98b36944994222d77606b4228718b3f
    fingerprint: 23c8fd4ef588f6c9cff62ea5246800afd53b22c9b0da46736e94f7f1197e19b8
    fingerprint_components:
      contract: 6d8350fd9380ac809ba61140cc8b4348f125da52c1412be822efe0450ea9c0ac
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
      - symbol_id: SYM-proof-brand-deepcarbon-color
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
      test_id: TEST-proof-brand-deepcarbon-color
      pattern:
        symbol_id: SYM-cli-report-brand-tokens
        type: string
        value: '#111318'
    certificate_digest: 10afc4df137de4b4beec1fec5861555ba0592da4f18c504598169394a7a087f0
    claim_bindings:
      - claim_key: CLAIM-293B472E51239938
        requirement_id: REQ-kibi-report-brand-colors
        fact_id: FACT-brand-deepcarbon-color
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: '#111318'
---
Proves that the Kibi deep carbon brand colour shall be #111318, against the code Kibi reads at ingest.