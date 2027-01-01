---
title: The origin review rules shall be exception-unapproved, exception-approval-self-attested, agent-requirement-unapproved and requirement-rationale-missing, by an exhaustive proof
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
    - symbol_id: SYM-proof-origin-review-rules
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-origin-review-rules
  proves:
    - CLAIM-F224C3BF5AE9F4B9
origin:
  kind: agent
  recorded_at: '2026-10-28T11:01:38.820Z'
id: TEST-proof-origin-review-rules
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-925b800ed2f8227e8d9b2f67
    test_id: TEST-proof-origin-review-rules
    scope: unit
    outcome: passed
    code_snapshot: 20c5f412998e063a0a5c6ad074ce886bd624e1d39aa91e3d96cbfa871d675efd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:19:11.283Z'
    finished_at: '2027-01-01T14:05:52.847Z'
    artifact_digest: e73ea1c6bd8bf8b43c91fff3f75dbb013f599a15435ac60a90480730e2602b1d
    contract_hash: 126b75bccd88adeded2b6d0452210947673dbd0a337fc7b33c79dc1bfb0e45c1
    binding_hash: 283d7143ec2adf45bf571304964d7191e1a2bfd6f75f123d8ae3e61680c4bb54
    fingerprint: 35376f7cc5ac050c5b4e37b1c37a973ad01b68672e10af6094293cf563c60531
    fingerprint_components:
      contract: 126b75bccd88adeded2b6d0452210947673dbd0a337fc7b33c79dc1bfb0e45c1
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
      - symbol_id: SYM-proof-origin-review-rules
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
      test_id: TEST-proof-origin-review-rules
      domain:
        symbol_id: SYM-const-origin-review-rules
        members:
          - exception-unapproved
          - exception-approval-self-attested
          - agent-requirement-unapproved
          - requirement-rationale-missing
      results:
        - member: exception-unapproved
          outcome: passed
        - member: exception-approval-self-attested
          outcome: passed
        - member: agent-requirement-unapproved
          outcome: passed
        - member: requirement-rationale-missing
          outcome: passed
    certificate_digest: 9d963df6d9836ac5db54195f219709cc523ac910b2e307966eb9cb106effc74b
    claim_bindings:
      - claim_key: CLAIM-F224C3BF5AE9F4B9
        requirement_id: REQ-kibi-entity-origin-vocabulary
        fact_id: FACT-origin-review-rules
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - agent-requirement-unapproved
            - exception-approval-self-attested
            - exception-unapproved
            - requirement-rationale-missing
---
Proves that the origin review rules shall be exception-unapproved, exception-approval-self-attested, agent-requirement-unapproved and requirement-rationale-missing, against the code Kibi reads at ingest.