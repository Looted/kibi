---
title: A proof producer shall be command, playwright, junit or tap, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-producer-kinds
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-producer-kinds
  proves:
    - CLAIM-5FD532ADAFB84B98
origin:
  kind: agent
  recorded_at: '2026-10-28T17:49:10.272Z'
id: TEST-proof-producer-kinds
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9a16b7c2a696a7981d78b11d
    test_id: TEST-proof-producer-kinds
    scope: unit
    outcome: passed
    code_snapshot: 3d7c2d53a3c91a90302443566632be5cd624a32cfadd91779fc2764c57abcb9c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T02:56:38.593Z'
    finished_at: '2027-01-01T03:21:53.311Z'
    artifact_digest: 66b6dd423fcb6e9eff8e89c1e7e3e460d390147dba80cc8aafe237155f9bfd5d
    contract_hash: f97c58d5f1222f3e7764f6677b196c8c39322fe0d3abae438ce2aac0b9e5124d
    binding_hash: c0e754d2125f7bbb7c8c6b062756335e2d7330a4c29ffbead72260d85e752893
    fingerprint: 0593db2ee6f61bf194b6b51f0baf1902005c1ab63b7dcd9a34137f7bc95e70d3
    fingerprint_components:
      contract: f97c58d5f1222f3e7764f6677b196c8c39322fe0d3abae438ce2aac0b9e5124d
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
      - symbol_id: SYM-proof-producer-kinds
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-producer-kinds
      domain:
        symbol_id: SYM-producer-kinds
        members:
          - command
          - playwright
          - junit
          - tap
      results:
        - member: command
          outcome: passed
        - member: playwright
          outcome: passed
        - member: junit
          outcome: passed
        - member: tap
          outcome: passed
    certificate_digest: 7ea349e71b1a0814c105fac9380f9544008ede78ff1e2195732bed8c9da2e6dc
    claim_bindings:
      - claim_key: CLAIM-5FD532ADAFB84B98
        requirement_id: REQ-kibi-proof-producers-and-storage
        fact_id: FACT-producer-kinds
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - command
            - junit
            - playwright
            - tap
---
Proves that a proof producer shall be command, playwright, junit or tap, against the code Kibi reads at ingest.