---
title: The missing context tag code shall be context_missing_tag, by a regex proof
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
    - symbol_id: SYM-proof-context-missing-tag-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-context-missing-tag-code
  proves:
    - CLAIM-D062BE9E6D27EA1F
origin:
  kind: agent
  recorded_at: '2026-10-28T20:29:51.703Z'
id: TEST-proof-context-missing-tag-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5a5ad4081adf8c3538755e79
    test_id: TEST-proof-context-missing-tag-code
    scope: unit
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 42b9a974602fadddddb67464bde48681a23f18320e6cb3fa999004894497d5cd
    binding_hash: 1d4fe6ebe9467e47757244d53799d836ecc8eed8aab35098205149873c0d4dc4
    fingerprint: 58e0fc4e89d1fc44a2b25d624809d4c80f962ea6c308290171ce3073dcdaf47f
    fingerprint_components:
      contract: 42b9a974602fadddddb67464bde48681a23f18320e6cb3fa999004894497d5cd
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
      - symbol_id: SYM-proof-context-missing-tag-code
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
      test_id: TEST-proof-context-missing-tag-code
      pattern:
        symbol_id: SYM-const-context-missing-tag-code
        type: string
        value: context_missing_tag
    certificate_digest: cb0c1344873f78989365303c74d800867a2b502daf44c37ca54df7ebb224d9f1
    claim_bindings:
      - claim_key: CLAIM-D062BE9E6D27EA1F
        requirement_id: REQ-cli-migration-context-codes
        fact_id: FACT-context-missing-tag-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: context_missing_tag
---
Proves that the missing context tag code shall be context_missing_tag, against the code Kibi reads at ingest.