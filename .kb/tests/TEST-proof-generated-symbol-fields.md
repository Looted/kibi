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
    receipt_id: PR-00dee9a947447f0d7a8d139d
    test_id: TEST-proof-generated-symbol-fields
    scope: unit
    outcome: passed
    code_snapshot: 097ab429350dc25f0baf7d4cdcf6739cc0aab278e38b547cc338ee83567900be
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T02:39:33.271Z'
    finished_at: '2026-12-22T03:03:52.272Z'
    artifact_digest: e1b72645ab52e645117e5da9f70da1b6176e49021c7918c3f345bd76f0c010b0
    contract_hash: dad5fd96efab10b1dbdd2ef1ca3d39fa9bea675cdbdcf1b30f2384f61717df27
    binding_hash: 7f49b0e5fe9e225cbe409934fbbe42804022b848e202f0886b7cdafb43fff0e5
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