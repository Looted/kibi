---
title: The predicate schema alignment step code shall be predicate_schema_alignment, by a regex proof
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
    - symbol_id: SYM-proof-predicate-alignment-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-plan-predicate-schema-alignment-code
  proves:
    - CLAIM-6EA0FEBFF172026F
origin:
  kind: agent
  recorded_at: '2026-10-28T18:53:59.080Z'
id: TEST-proof-predicate-alignment-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b8801b4ffd1db4e5479d5260
    test_id: TEST-proof-predicate-alignment-code
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 85ed061e33ca3033f23067bf297733e387c09a052f55bbe71c21922c6a9d1c0b
    binding_hash: 2f4241e8b4838bf94c725b866c14ade5dbbc0df41127f27dd11be702f782c4b6
    fingerprint: ba43fb90995d68551e7c36cd0dc691ac21765fa3b4efa6ae33c99bf0a35dd195
    fingerprint_components:
      contract: 85ed061e33ca3033f23067bf297733e387c09a052f55bbe71c21922c6a9d1c0b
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
      - symbol_id: SYM-proof-predicate-alignment-code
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
      test_id: TEST-proof-predicate-alignment-code
      pattern:
        symbol_id: SYM-migration-plan-predicate-schema-alignment-code
        type: string
        value: predicate_schema_alignment
    certificate_digest: 4c9a8af21e2927a22318f4cb1dee616ad01bdd45cc6747df835c90bae8a4f4a6
    claim_bindings:
      - claim_key: CLAIM-6EA0FEBFF172026F
        requirement_id: REQ-agent-migration-plan-codes
        fact_id: FACT-predicate-alignment-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: predicate_schema_alignment
---
Proves that the predicate schema alignment step code shall be predicate_schema_alignment, against the code Kibi reads at ingest.