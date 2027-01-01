---
title: The word share that ties two value facts is 0.5, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-quantity-word-share
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-quantity-layer-quantity-word-share
  proves:
    - CLAIM-FB2AD2FC43C16DBB
origin:
  kind: agent
  recorded_at: '2026-11-17T06:00:13.014Z'
id: TEST-proof-quantity-word-share
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-297ff4a35a558c937cafd3db
    test_id: TEST-proof-quantity-word-share
    scope: unit
    outcome: passed
    code_snapshot: efa8f6d9c151a69d7331d25e3ff16719149f26adf06615d1bc5ab621fe9ec3fc
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T12:45:37.546Z'
    finished_at: '2027-01-01T13:00:09.809Z'
    artifact_digest: 54906674b239bd7c610c0b14bb3597702b0d9de5bb2207fe190e7c5ce0df4045
    contract_hash: fc881b28ae09d1f1424630c68a1deee7f1760a7c4f0863772c3ceaea583cb036
    binding_hash: 8ac7377f9ede8abb34b0e3032aaf12c2a17198df3eb892e951bf1b32fbfa8030
    fingerprint: 548d795c44ecda506794967258c20165078d6ff539d42216be3df7d45863c373
    fingerprint_components:
      contract: fc881b28ae09d1f1424630c68a1deee7f1760a7c4f0863772c3ceaea583cb036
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
      - symbol_id: SYM-proof-quantity-word-share
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-quantity-word-share
      variable: word_share
      value_type: real
      assumptions:
        - operator: eq
          value: 0.5
      claim:
        operator: eq
        value: 0.5
    certificate_digest: 3810203608880ea87fa94a21c7de452290d1af8ebc78105f3b72c021ba8af3a8
    claim_bindings:
      - claim_key: CLAIM-FB2AD2FC43C16DBB
        requirement_id: REQ-check-quantity-duplicate-pairing
        fact_id: FACT-check-quantity-duplicate-word-share
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 0.5
          value_type: real
          variable: word_share
---
Proves that the share of words property keys or claim texts must have in common to tie two value facts is 0.5, against the code Kibi reads at ingest.