---
title: The agent requirement review queue shall list at most 25 requirements, by an arithmetic proof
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
    - symbol_id: SYM-proof-agent-requirement-review-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-origin-review-agent-requirement-review-limit
  proves:
    - CLAIM-75316AACB6C1F49E
origin:
  kind: agent
  recorded_at: '2026-10-28T10:36:24.803Z'
id: TEST-proof-agent-requirement-review-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-55356e0942d59cd4e01edc5f
    test_id: TEST-proof-agent-requirement-review-limit
    scope: unit
    outcome: passed
    code_snapshot: b13117e1c9656d58f72b093f8767c50fe39cab125a708151a23fc4aec807aaa9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:32:49.588Z'
    finished_at: '2027-01-02T02:39:35.473Z'
    artifact_digest: 24dcd89ace650cce9ccb97d55f93105f231bd1a9a2feb2f1a1228b7c1cd9355d
    contract_hash: 5f3b69a51ea0ceb74c8752059d9ea5f63481b8b2cbf5599fa1aa671adbcc62a1
    binding_hash: 80e4124eb0a3259b78707034349943da16d973cdfdddb14975261976233058e1
    fingerprint: 740fe4d59bcf043c924f76aba77bd34db593f52425e2f0865faa47447c1e4f71
    fingerprint_components:
      contract: 5f3b69a51ea0ceb74c8752059d9ea5f63481b8b2cbf5599fa1aa671adbcc62a1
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
      - symbol_id: SYM-proof-agent-requirement-review-limit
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
      test_id: TEST-proof-agent-requirement-review-limit
      variable: agent_requirement_review_limit
      value_type: int
      assumptions:
        - operator: eq
          value: 25
      claim:
        operator: eq
        value: 25
    certificate_digest: 48c1b3763a9e07965eb21db718c457f39e63d4201fa4aa48462875d4222c541f
    claim_bindings:
      - claim_key: CLAIM-75316AACB6C1F49E
        requirement_id: REQ-kibi-agent-requirement-review-limit
        fact_id: FACT-agent-requirement-review-limit
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 25
          value_type: int
          variable: agent_requirement_review_limit
---
Proves that the agent requirement review queue shall list at most 25 requirements, against the code Kibi reads at ingest.