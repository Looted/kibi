---
title: The logic IR version shall be kibi.logic.v1, by a regex proof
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
    - symbol_id: SYM-proof-logic-ir-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-logic-ir-LOGIC_IR_VERSION
  proves:
    - CLAIM-9C471A9A9A09BBF9
origin:
  kind: agent
  recorded_at: '2026-10-28T17:18:52.726Z'
id: TEST-proof-logic-ir-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-499fd8e7d8e1b3b5a7a47865
    test_id: TEST-proof-logic-ir-version
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 78cefca1d5171687e659070177ce7b3f5b148049a94b62c5f956da1681057a1c
    binding_hash: fc4bd61807b3bd864742607c19538ed018e2a9946bf43a1fffdd1904e47b3546
    fingerprint: f72afe2638f0d3ff4fad1c9572a7ce8c04acbaf567ac51f7d1e270fd09c2fdc0
    fingerprint_components:
      contract: 78cefca1d5171687e659070177ce7b3f5b148049a94b62c5f956da1681057a1c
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
      - symbol_id: SYM-proof-logic-ir-version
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
      test_id: TEST-proof-logic-ir-version
      pattern:
        symbol_id: SYM-cli-logic-ir-LOGIC_IR_VERSION
        type: string
        value: kibi.logic.v1
    certificate_digest: c5273bb390856833282fda32690e47c7ed54226407e7ad3c77739649bcf3dfb4
    claim_bindings:
      - claim_key: CLAIM-9C471A9A9A09BBF9
        requirement_id: REQ-kibi-logic-rule-limits
        fact_id: FACT-logic-ir-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.logic.v1
---
Proves that the logic IR version shall be kibi.logic.v1, against the code Kibi reads at ingest.