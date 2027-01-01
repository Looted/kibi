---
title: An intent claim kind shall be intent, observation or open_question, by an exhaustive proof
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
    - symbol_id: SYM-proof-intent-claim-kinds
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-kibi-bootstrap-cli-src-operations-bootstrap-types-intent-claim-kinds
  proves:
    - CLAIM-1CF6616CDA0B4638
origin:
  kind: agent
  recorded_at: '2026-10-28T19:19:55.320Z'
id: TEST-proof-intent-claim-kinds
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-452a3eb554b21943a6e0c59e
    test_id: TEST-proof-intent-claim-kinds
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 5fd0d2fa5ce2a5b5c77392959da362af30a12c548f9e62de24207b416d2a4f92
    binding_hash: 8b1d3eabb49de6116b8a4476913a61f796135b498de687629a6341e8ef0f1be4
    fingerprint: 391ca81672a282c848a5899abd1747bdda81517cf54f74e534e89dfe075c38aa
    fingerprint_components:
      contract: 5fd0d2fa5ce2a5b5c77392959da362af30a12c548f9e62de24207b416d2a4f92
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
      - symbol_id: SYM-proof-intent-claim-kinds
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
      test_id: TEST-proof-intent-claim-kinds
      domain:
        symbol_id: SYM-kibi-bootstrap-cli-src-operations-bootstrap-types-intent-claim-kinds
        members:
          - intent
          - observation
          - open_question
      results:
        - member: intent
          outcome: passed
        - member: observation
          outcome: passed
        - member: open_question
          outcome: passed
    certificate_digest: e6a6fa9c9c14a654ca94e5fc174bf70d0797a0c4a483a975c36c9c44947b8b31
    claim_bindings:
      - claim_key: CLAIM-1CF6616CDA0B4638
        requirement_id: REQ-kibi-knowledge-source-vocabulary
        fact_id: FACT-intent-claim-kinds
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - intent
            - observation
            - open_question
---
Proves that an intent claim kind shall be intent, observation or open_question, against the code Kibi reads at ingest.