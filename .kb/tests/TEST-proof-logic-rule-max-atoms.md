---
title: A logical rule shall hold at most 64 atoms, by an arithmetic proof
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
    - symbol_id: SYM-proof-logic-rule-max-atoms
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-logic-ir-LOGIC_RULE_MAX_ATOMS
  proves:
    - CLAIM-4D43FA87C153EBE8
origin:
  kind: agent
  recorded_at: '2026-10-28T17:19:12.343Z'
id: TEST-proof-logic-rule-max-atoms
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-98328b4e89b8d3b7f6d721fd
    test_id: TEST-proof-logic-rule-max-atoms
    scope: unit
    outcome: passed
    code_snapshot: 66f12167aa49685e28b75800b278c4f1718a69d255032d475fffc7b40f2017a1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T02:53:48.919Z'
    finished_at: '2026-12-24T02:53:49.049Z'
    artifact_digest: 6e9512cdc94c8c2942409448f93a91b1158e4b5ebfd598851be3192fe1761be9
    contract_hash: d4a00337bb908d4673f53a467703db494cb3de42bfeb176b1cde331511897e09
    binding_hash: 293e8103c3fa519ff1fe7a8a9cda8ec1fd2d5a86346d9648eb38389c65a90e0b
    fingerprint: 4e9718662934697ffe1ebd083de23842690f9e59537bb57638afc30c7832abe2
    fingerprint_components:
      contract: d4a00337bb908d4673f53a467703db494cb3de42bfeb176b1cde331511897e09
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
      - symbol_id: SYM-proof-logic-rule-max-atoms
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
      test_id: TEST-proof-logic-rule-max-atoms
      variable: max_atoms
      value_type: int
      assumptions:
        - operator: eq
          value: 64
      claim:
        operator: eq
        value: 64
    certificate_digest: 72aca3c5c0c15e06f9ad775d04153f4c0e2828820a6dae01a99d12d7bec77769
    claim_bindings:
      - claim_key: CLAIM-4D43FA87C153EBE8
        requirement_id: REQ-kibi-logic-rule-limits
        fact_id: FACT-logic-rule-max-atoms
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 64
          value_type: int
          variable: max_atoms
---
Proves that a logical rule shall hold at most 64 atoms, against the code Kibi reads at ingest.