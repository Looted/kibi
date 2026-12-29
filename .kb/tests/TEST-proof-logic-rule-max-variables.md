---
title: A logical rule shall use at most 32 variables, by an arithmetic proof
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
    - symbol_id: SYM-proof-logic-rule-max-variables
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-logic-ir-LOGIC_RULE_MAX_VARIABLES
  proves:
    - CLAIM-FA3DB343EC00BA03
origin:
  kind: agent
  recorded_at: '2026-10-28T17:19:50.760Z'
id: TEST-proof-logic-rule-max-variables
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2fd0d13da63c32f843743a31
    test_id: TEST-proof-logic-rule-max-variables
    scope: unit
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: 6eaf777d426e4948dbb2970caeefbb4e0672df3d48bb8ee87d1b44abbc61618c
    binding_hash: 565ad6500db08b1b5e71da6df49075eac670071b0d8f31ac0824c571e2e4eca0
    fingerprint: 9160f3a63f887607844c774fe94662f9a6f39da415c7125e2d8a483460bcb16e
    fingerprint_components:
      contract: 6eaf777d426e4948dbb2970caeefbb4e0672df3d48bb8ee87d1b44abbc61618c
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
      - symbol_id: SYM-proof-logic-rule-max-variables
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
      test_id: TEST-proof-logic-rule-max-variables
      variable: max_variables
      value_type: int
      assumptions:
        - operator: eq
          value: 32
      claim:
        operator: eq
        value: 32
    certificate_digest: a7db188f58d2212e6502da4423aa65d7eaede3afc250415fead120e794929f4e
    claim_bindings:
      - claim_key: CLAIM-FA3DB343EC00BA03
        requirement_id: REQ-kibi-logic-rule-limits
        fact_id: FACT-logic-rule-max-variables
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 32
          value_type: int
          variable: max_variables
---
Proves that a logical rule shall use at most 32 variables, against the code Kibi reads at ingest.