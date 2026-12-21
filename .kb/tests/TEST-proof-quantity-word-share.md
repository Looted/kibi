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
    receipt_id: PR-69dbcc8aa553ac5edfc59b28
    test_id: TEST-proof-quantity-word-share
    scope: unit
    outcome: passed
    code_snapshot: be7744ad630b19ad6f0de4f116513df2249f5aeada720d46d7d8351999e8939a
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T18:27:10.983Z'
    finished_at: '2026-12-21T18:41:30.869Z'
    artifact_digest: 551d0a8ecf441c8586ede86b4fb32aa51ffb2fe36dca31f1656fb8580a59439a
    contract_hash: fc881b28ae09d1f1424630c68a1deee7f1760a7c4f0863772c3ceaea583cb036
    binding_hash: a35a2253810d30b86199cda8f59761dfb3186544ce4c18981db7f2977422acf2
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