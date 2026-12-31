---
title: The unapproved agent requirements review action id shall be review-agent-requirements-unapproved, by a regex proof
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
    - symbol_id: SYM-proof-agent-review-action
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-AGENT_REQUIREMENTS_REVIEW_ACTION_ID
  proves:
    - CLAIM-466F2FF82989BF7A
origin:
  kind: agent
  recorded_at: '2026-10-28T20:25:41.890Z'
id: TEST-proof-agent-review-action
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ba2c22e22d09ed6aca22a93c
    test_id: TEST-proof-agent-review-action
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: 8a53af9e75e4fbca53ac6281245d1be4445d20ba7efd5116bcbf58651126bca3
    binding_hash: fedd3452a516ec0ccc36c6d9488bfeb10957e0ec4dd82801d765914300e68cbc
    fingerprint: 6937fe39cf6912821f3e34650e564ee01efbcec14038332c17543f0b867f73c1
    fingerprint_components:
      contract: 8a53af9e75e4fbca53ac6281245d1be4445d20ba7efd5116bcbf58651126bca3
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
      - symbol_id: SYM-proof-agent-review-action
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
      test_id: TEST-proof-agent-review-action
      pattern:
        symbol_id: SYM-schema6-check-actions-AGENT_REQUIREMENTS_REVIEW_ACTION_ID
        type: string
        value: review-agent-requirements-unapproved
    certificate_digest: 63a506b091096b76b7e114954e348a4df93c014b13d065be071c7b7acca93076
    claim_bindings:
      - claim_key: CLAIM-466F2FF82989BF7A
        requirement_id: REQ-kibi-lifecycle-review-actions
        fact_id: FACT-agent-review-action
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review-agent-requirements-unapproved
---
Proves that the unapproved agent requirements review action id shall be review-agent-requirements-unapproved, against the code Kibi reads at ingest.