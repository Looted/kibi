---
title: A proof binding kind shall be native_case or aggregate_run, by an exhaustive proof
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
    - symbol_id: SYM-proof-proof-binding-kinds
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-proof-binding-kinds
  proves:
    - CLAIM-3A5E7E22374EF666
origin:
  kind: agent
  recorded_at: '2026-10-28T17:48:33.832Z'
id: TEST-proof-proof-binding-kinds
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5b640298026d53d4f1a18d0c
    test_id: TEST-proof-proof-binding-kinds
    scope: unit
    outcome: passed
    code_snapshot: 39c10a59f1064ae4cb6e0b9b29aba252c44bb204d3bf57ec60546da8b5ce083e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:00:27.710Z'
    finished_at: '2027-01-02T02:08:51.070Z'
    artifact_digest: 413c830e2f6cb618f8e91146363dbd338dcdf725d06fa8c06edcaf30138fb4b2
    contract_hash: ef0554c996722ce79e70a76a7e0d2d16740ad75fa5d546438b26470f744b1b6d
    binding_hash: 89ba1e04c95aaa7d4e4a2ff2969104c648e45c8ec801a8c241fd75e2cee53297
    fingerprint: 24ad3e78434b208a4f0a43d72014b1acb471f4abb17374e86680395989b663e0
    fingerprint_components:
      contract: ef0554c996722ce79e70a76a7e0d2d16740ad75fa5d546438b26470f744b1b6d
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
      - symbol_id: SYM-proof-proof-binding-kinds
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
      test_id: TEST-proof-proof-binding-kinds
      domain:
        symbol_id: SYM-proof-binding-kinds
        members:
          - native_case
          - aggregate_run
      results:
        - member: native_case
          outcome: passed
        - member: aggregate_run
          outcome: passed
    certificate_digest: be7c936ac454c282a122d7503d82714c8be5ccf81f011d57f04f108f1e1e5c8f
    claim_bindings:
      - claim_key: CLAIM-3A5E7E22374EF666
        requirement_id: REQ-kibi-proof-contract-vocabulary
        fact_id: FACT-proof-binding-kinds
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - aggregate_run
            - native_case
---
Proves that a proof binding kind shall be native_case or aggregate_run, against the code Kibi reads at ingest.