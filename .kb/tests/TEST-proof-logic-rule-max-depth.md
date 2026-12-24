---
title: A logical rule shall nest at most 16 levels deep, by an arithmetic proof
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
    - symbol_id: SYM-proof-logic-rule-max-depth
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-logic-ir-LOGIC_RULE_MAX_DEPTH
  proves:
    - CLAIM-FEB9A725F1FA8930
origin:
  kind: agent
  recorded_at: '2026-10-28T17:19:31.672Z'
id: TEST-proof-logic-rule-max-depth
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-95fffe9d9b912618ffb1b0fd
    test_id: TEST-proof-logic-rule-max-depth
    scope: unit
    outcome: passed
    code_snapshot: 66f12167aa49685e28b75800b278c4f1718a69d255032d475fffc7b40f2017a1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T02:53:55.117Z'
    finished_at: '2026-12-24T02:53:55.221Z'
    artifact_digest: 96f44ea3a21d92fe1f83a08273458afa2b895ecb7c8d1739fadbad845d3e5fb2
    contract_hash: 245519b78541fc25227774d731bdb323dffcc1416b62b3433f0540d51810cd09
    binding_hash: 05230e4aa023bd0bc83c4fa2f4698c1c0f5d4e64b229083049533dd764ab307c
    fingerprint: 80b06374b450d32c6849523d232a9ffbaa8c67715843554eeefa5bc5836db26c
    fingerprint_components:
      contract: 245519b78541fc25227774d731bdb323dffcc1416b62b3433f0540d51810cd09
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
      - symbol_id: SYM-proof-logic-rule-max-depth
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
      test_id: TEST-proof-logic-rule-max-depth
      variable: max_depth
      value_type: int
      assumptions:
        - operator: eq
          value: 16
      claim:
        operator: eq
        value: 16
    certificate_digest: 7a816fadf660f026b3e71b3103e712996b0b7633bf15ded48aec24b63d8375b5
    claim_bindings:
      - claim_key: CLAIM-FEB9A725F1FA8930
        requirement_id: REQ-kibi-logic-rule-limits
        fact_id: FACT-logic-rule-max-depth
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 16
          value_type: int
          variable: max_depth
---
Proves that a logical rule shall nest at most 16 levels deep, against the code Kibi reads at ingest.