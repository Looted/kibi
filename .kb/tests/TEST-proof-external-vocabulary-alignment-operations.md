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
    receipt_id: PR-4d870def6fdb3a1adddf023e
    test_id: TEST-proof-external-vocabulary-alignment-operations
    scope: unit
    outcome: passed
    code_snapshot: d04dbf803e80dcd0bea7bbe08537e831e17196c444c56431ecaa9219eae11788
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-22T11:16:24.772Z'
    finished_at: '2026-12-22T11:16:25.018Z'
    artifact_digest: 3213d4bd706237b94446bcf490d78e0957d901efc25eff1ddebc9e435ec52ccb
    contract_hash: 11a0b992e18cc1662b2350452d97af4754b9865a2c54293c2a5f4e1213eea117
    binding_hash: 16a7f40f808247d0bfb4d593ff9dc6ac267eb86aa4cf7af02cf962ac9b3f01c9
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