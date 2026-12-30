---
title: The generated symbol fields shall be sourceLine, sourceColumn, sourceEndLine, sourceEndColumn and coordinatesGeneratedAt, by an exhaustive proof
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
    - symbol_id: SYM-proof-generated-symbol-fields
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-GENERATED_SYMBOL_FIELDS
  proves:
    - CLAIM-5A378556E38551B7
origin:
  kind: agent
  recorded_at: '2026-10-28T11:13:32.821Z'
id: TEST-proof-generated-symbol-fields
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8f71530426a89579ae29d912
    test_id: TEST-proof-generated-symbol-fields
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:36.196Z'
    finished_at: '2026-12-30T04:59:35.485Z'
    artifact_digest: b943924f4c374d434723716389f26b112c5ccee8922a09da65f2879c18b89854
    contract_hash: dad5fd96efab10b1dbdd2ef1ca3d39fa9bea675cdbdcf1b30f2384f61717df27
    binding_hash: 81236113f41938546c99c908c4b95fb9092b1d244c85d70def4e60f2f701b9eb
    fingerprint: c8eff9736639fb657502bc7a0bcf4cc2e0485c9db8bd7ebea33191aa7bea2c59
    fingerprint_components:
      contract: dad5fd96efab10b1dbdd2ef1ca3d39fa9bea675cdbdcf1b30f2384f61717df27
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
      - symbol_id: SYM-proof-generated-symbol-fields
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
      test_id: TEST-proof-generated-symbol-fields
      domain:
        symbol_id: SYM-GENERATED_SYMBOL_FIELDS
        members:
          - sourceLine
          - sourceColumn
          - sourceEndLine
          - sourceEndColumn
          - coordinatesGeneratedAt
      results:
        - member: sourceLine
          outcome: passed
        - member: sourceColumn
          outcome: passed
        - member: sourceEndLine
          outcome: passed
        - member: sourceEndColumn
          outcome: passed
        - member: coordinatesGeneratedAt
          outcome: passed
    certificate_digest: 87ef25fc92a377d6e0972b781bdeda54968d760f65a973c26557c165a936efef
    claim_bindings:
      - claim_key: CLAIM-5A378556E38551B7
        requirement_id: REQ-generated-coordinate-settings
        fact_id: FACT-generated-symbol-fields
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - coordinatesGeneratedAt
            - sourceColumn
            - sourceEndColumn
            - sourceEndLine
            - sourceLine
---
Proves that the generated symbol fields shall be sourceLine, sourceColumn, sourceEndLine, sourceEndColumn and coordinatesGeneratedAt, against the code Kibi reads at ingest.