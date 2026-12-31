---
title: The predicate key arguments review code shall be review_predicate_key_arguments, by a regex proof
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
    - symbol_id: SYM-proof-predicate-key-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-PREDICATE_KEY_ARGUMENTS_REVIEW_CODE
  proves:
    - CLAIM-99283E7F3C085DEB
origin:
  kind: agent
  recorded_at: '2026-10-28T20:27:25.845Z'
id: TEST-proof-predicate-key-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ad2a59384403ecb4784921fb
    test_id: TEST-proof-predicate-key-review-code
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:03:55.237Z'
    finished_at: '2026-12-30T22:53:44.826Z'
    artifact_digest: c5a76d29a38b7575cf076f80c0eb1210c915cb1fa7d6f9c3e1a1d2e299fab9e1
    contract_hash: ce8c18fa143c797d8792c351e381e73a2fd18d4c68b597b9b2a13a41a2edb452
    binding_hash: 22d7d232083ab60eb6829711fb5d8278e22fe78c2e4ff40e0dd55c8b0fb5d072
    fingerprint: e38a3b30ca26b800b208843593c778f6d8be5caff80e69c7b0bd69f4c89b284d
    fingerprint_components:
      contract: ce8c18fa143c797d8792c351e381e73a2fd18d4c68b597b9b2a13a41a2edb452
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
      - symbol_id: SYM-proof-predicate-key-review-code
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
      test_id: TEST-proof-predicate-key-review-code
      pattern:
        symbol_id: SYM-schema6-check-actions-PREDICATE_KEY_ARGUMENTS_REVIEW_CODE
        type: string
        value: review_predicate_key_arguments
    certificate_digest: 113e83da91b36e9435dc59e6f61c2680479e24eee1a25a9dc287d7205414399c
    claim_bindings:
      - claim_key: CLAIM-99283E7F3C085DEB
        requirement_id: REQ-kibi-lifecycle-review-actions
        fact_id: FACT-predicate-key-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review_predicate_key_arguments
---
Proves that the predicate key arguments review code shall be review_predicate_key_arguments, against the code Kibi reads at ingest.