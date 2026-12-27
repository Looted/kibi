---
title: The maximum source analysis input shall be 5242880 code units, by an arithmetic proof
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
    - symbol_id: SYM-proof-source-analysis-max-input
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-source-analysis-v2-max-input-code-units
  proves:
    - CLAIM-82659EB982EDC5B2
origin:
  kind: agent
  recorded_at: '2026-10-28T10:52:19.448Z'
id: TEST-proof-source-analysis-max-input
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1c981e0f1e28a3d2700a8874
    test_id: TEST-proof-source-analysis-max-input
    scope: unit
    outcome: passed
    code_snapshot: 8d6ee3ce18de8d8f846812b1ce222e1993ee5b281de2c36f219890bc80fe6200
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T23:53:34.129Z'
    finished_at: '2026-12-27T00:02:20.952Z'
    artifact_digest: 67f5d88f88c74ac67456ae96984c347129d84253b7c79f9dbb5b926974774f4f
    contract_hash: 22028699441fe6c8a1f9bed5773aafb6dbb910308bba94a056186cbd7502a4f5
    binding_hash: 2e405ea5e3de05e5bc1eff899aa7b0aa14b0d285a2dd66c17ad2938fac56d059
    fingerprint: c19fa4d4f579f4b0f3ab603497a2637d50c71c42b19736d0cff89f2cb11751b6
    fingerprint_components:
      contract: 22028699441fe6c8a1f9bed5773aafb6dbb910308bba94a056186cbd7502a4f5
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
      - symbol_id: SYM-proof-source-analysis-max-input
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
      test_id: TEST-proof-source-analysis-max-input
      variable: max_input_code_units
      value_type: int
      assumptions:
        - operator: eq
          value: 5242880
      claim:
        operator: eq
        value: 5242880
    certificate_digest: 567e1ac5a5a6c278aab4e4ef8a9f00e1c0abdbaee0afd49f6df6e8ac9dde43b2
    claim_bindings:
      - claim_key: CLAIM-82659EB982EDC5B2
        requirement_id: REQ-capability-plugin-source-analysis-input-limit
        fact_id: FACT-source-analysis-max-input
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 5242880
          value_type: int
          variable: max_input_code_units
---
Proves that the maximum source analysis input shall be 5242880 code units, against the code Kibi reads at ingest.