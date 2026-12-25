---
title: Decision firmness shall start at KB schema version 9, by an arithmetic proof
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
    - symbol_id: SYM-proof-decision-firmness-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-schema6-DECISION_FIRMNESS_SCHEMA_VERSION
  proves:
    - CLAIM-0061976CDD089FC0
origin:
  kind: agent
  recorded_at: '2026-10-28T11:03:31.982Z'
id: TEST-proof-decision-firmness-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-efed2f08c1f4ebc0f659f773
    test_id: TEST-proof-decision-firmness-schema-version
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: b693d0c9fbcc845875326667132b38354115edcb6a7d44a14bc81574b8e91b66
    binding_hash: c720a89a5c6cfc7edfe228a06d35952b71fae0356097939acad01157f42cf34b
    fingerprint: f2dc61532013b02e2344a8a0dcada34d2bf8a133e5d391555c9178a1cc8c1acc
    fingerprint_components:
      contract: b693d0c9fbcc845875326667132b38354115edcb6a7d44a14bc81574b8e91b66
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
      - symbol_id: SYM-proof-decision-firmness-schema-version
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
      test_id: TEST-proof-decision-firmness-schema-version
      variable: firmness_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 9
      claim:
        operator: eq
        value: 9
    certificate_digest: 793c15e5524ebeab71cbfdef51eabc54e510dc599c1c39c52c655f93d2084bae
    claim_bindings:
      - claim_key: CLAIM-0061976CDD089FC0
        requirement_id: REQ-kb-decision-firmness-rule-ids
        fact_id: FACT-decision-firmness-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 9
          value_type: int
          variable: firmness_schema_version
---
Proves that decision firmness shall start at KB schema version 9, against the code Kibi reads at ingest.