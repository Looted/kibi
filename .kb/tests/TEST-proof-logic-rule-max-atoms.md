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
    receipt_id: PR-8e48b29d7faf2f0bda35f55d
    test_id: TEST-proof-logic-rule-max-atoms
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: d4a00337bb908d4673f53a467703db494cb3de42bfeb176b1cde331511897e09
    binding_hash: 3f82e0ec73ecf01a52e52572eec3e3b8fa0076fa4019c0a6367af5b9db9999e1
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