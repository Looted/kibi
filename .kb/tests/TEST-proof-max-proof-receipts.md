---
title: Kibi shall keep at most 50 proof receipts per test, by an arithmetic proof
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
    - symbol_id: SYM-proof-max-proof-receipts
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-max-proof-receipts
  proves:
    - CLAIM-B299410215E2FC50
origin:
  kind: agent
  recorded_at: '2026-10-28T17:50:08.575Z'
id: TEST-proof-max-proof-receipts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-deb5210de1d30ad31f8a2125
    test_id: TEST-proof-max-proof-receipts
    scope: unit
    outcome: passed
    code_snapshot: 95cf0ae8ed48a0ee9f562e34fa6741a5d9486ac236fdc198a0a6dfae99f3954b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T09:51:05.185Z'
    finished_at: '2027-01-01T09:51:11.859Z'
    artifact_digest: d8d18164b85fb5c18b38b883318ece2826beb9215153978744fda53ff8972f27
    contract_hash: 926c1d5cf3c698585d466d7c96c8f5b1447e42d968cd662397aa68044abaaee5
    binding_hash: 615c5d50166d2cdcebe7fe58db9e1523f22715f37b4db372df43e8c6366cd5ef
    fingerprint: 69a966f46657664f8b3593d133c770a72bc5ce3a1f8fb68e0b16f00d60378a00
    fingerprint_components:
      contract: 926c1d5cf3c698585d466d7c96c8f5b1447e42d968cd662397aa68044abaaee5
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
      - symbol_id: SYM-proof-max-proof-receipts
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
      test_id: TEST-proof-max-proof-receipts
      variable: max_receipts
      value_type: int
      assumptions:
        - operator: eq
          value: 50
      claim:
        operator: eq
        value: 50
    certificate_digest: 5bfdb890d7f722d3fd64c56e8c1db522248f7df8c173d1b0c3b4ce8a9e973e57
    claim_bindings:
      - claim_key: CLAIM-B299410215E2FC50
        requirement_id: REQ-kibi-proof-retention-limits
        fact_id: FACT-max-proof-receipts
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 50
          value_type: int
          variable: max_receipts
---
Proves that kibi shall keep at most 50 proof receipts per test, against the code Kibi reads at ingest.