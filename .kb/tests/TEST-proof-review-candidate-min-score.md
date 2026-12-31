---
title: The minimum contradiction review candidate score shall be 0.1, by an arithmetic proof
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
    - symbol_id: SYM-proof-review-candidate-min-score
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-review-candidate-min-score
  proves:
    - CLAIM-9C053936BB885A8E
origin:
  kind: agent
  recorded_at: '2026-10-28T10:43:15.600Z'
id: TEST-proof-review-candidate-min-score
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3dd79dd2a6a2d4926cb30046
    test_id: TEST-proof-review-candidate-min-score
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: fea3e57a06e3c245c47abf6c6923860230a0608a3a59cb4119180d53099a8db5
    binding_hash: 36baf93c144544fcc2646098d4d79d929f787e387aef85f3d896970e180278bb
    fingerprint: cbe003fd50882369cf275f1cc433815d06fec4b71e096fcfba9b8fc64f0607cd
    fingerprint_components:
      contract: fea3e57a06e3c245c47abf6c6923860230a0608a3a59cb4119180d53099a8db5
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
      - symbol_id: SYM-proof-review-candidate-min-score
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
      test_id: TEST-proof-review-candidate-min-score
      variable: min_candidate_score
      value_type: real
      assumptions:
        - operator: eq
          value: 0.1
      claim:
        operator: eq
        value: 0.1
    certificate_digest: 4cd2e8523f8fa012bcec90fd4b63ae8438cf2b89b95d4d28e8e475e6cede6d82
    claim_bindings:
      - claim_key: CLAIM-9C053936BB885A8E
        requirement_id: REQ-kibi-contradiction-review-limits
        fact_id: FACT-review-candidate-min-score
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 0.1
          value_type: real
          variable: min_candidate_score
---
Proves that the minimum contradiction review candidate score shall be 0.1, against the code Kibi reads at ingest.