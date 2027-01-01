---
title: An external vocabulary alignment provider shall run only for kb_model_requirement or kb_plan_bootstrap, by an exhaustive proof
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
    - symbol_id: SYM-proof-external-vocabulary-alignment-operations
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-external-vocabulary-alignment-operations
  proves:
    - CLAIM-1CBAF9C43860C95E
origin:
  kind: agent
  recorded_at: '2026-10-28T10:46:27.769Z'
id: TEST-proof-external-vocabulary-alignment-operations
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-95a488b44d4b9e26b01d6f4c
    test_id: TEST-proof-external-vocabulary-alignment-operations
    scope: unit
    outcome: passed
    code_snapshot: bb6c16df67ace090f92735e0a2e39458a97be1cca995ed67cddf8f60b78bfdfc
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T07:34:44.512Z'
    finished_at: '2027-01-01T07:46:39.137Z'
    artifact_digest: cdb8abd2e875bf88cded50bf91ed9b1508f964991f46f62e240a768bc8d21eb5
    contract_hash: 11a0b992e18cc1662b2350452d97af4754b9865a2c54293c2a5f4e1213eea117
    binding_hash: 631530710c7306f243c428430411e1592316d6a3ac0c95f38c19a96655d09d51
    fingerprint: ca00f5a362d351497ea9fcf8afce0e50b1ec2e6d43f1b8dde14887fbc3239680
    fingerprint_components:
      contract: 11a0b992e18cc1662b2350452d97af4754b9865a2c54293c2a5f4e1213eea117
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
      - symbol_id: SYM-proof-external-vocabulary-alignment-operations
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
      test_id: TEST-proof-external-vocabulary-alignment-operations
      domain:
        symbol_id: SYM-const-external-vocabulary-alignment-operations
        members:
          - kb_model_requirement
          - kb_plan_bootstrap
      results:
        - member: kb_model_requirement
          outcome: passed
        - member: kb_plan_bootstrap
          outcome: passed
    certificate_digest: 9aec8ffb24b5690981bc6206ddff99054a2ccecda4b8396257844e63cf879fdd
    claim_bindings:
      - claim_key: CLAIM-1CBAF9C43860C95E
        requirement_id: REQ-kibi-vocabulary-alignment-settings-v2
        fact_id: FACT-external-vocabulary-alignment-operations-v2
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - kb_model_requirement
            - kb_plan_bootstrap
---
Proves that an external vocabulary alignment provider shall run only for kb_model_requirement, against the code Kibi reads at ingest.