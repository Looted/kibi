---
title: The polarity value backfill code shall be polarity_value_backfill, by a regex proof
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
    - symbol_id: SYM-proof-polarity-backfill-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migrate-polarity-backfill-code
  proves:
    - CLAIM-9D5492D92C96C6BA
origin:
  kind: agent
  recorded_at: '2026-10-28T18:51:06.683Z'
id: TEST-proof-polarity-backfill-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-db2d1efa5a9b1c8a9b5ba620
    test_id: TEST-proof-polarity-backfill-code
    scope: unit
    outcome: passed
    code_snapshot: 097ab429350dc25f0baf7d4cdcf6739cc0aab278e38b547cc338ee83567900be
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T02:39:33.271Z'
    finished_at: '2026-12-22T03:03:52.272Z'
    artifact_digest: e1b72645ab52e645117e5da9f70da1b6176e49021c7918c3f345bd76f0c010b0
    contract_hash: 2b5986489b1940817f5ff92fbef32d89847aba35859ad0a904d0fe152ac0c262
    binding_hash: b397c7f555f9e2cee66bbfd1dc89392d1462b8d3eab3bbc4da5bdb16aa8966c4
    fingerprint: 8b69b1a5212c41feab0746e987e5196efbf984a9b948d3f8e1cde67cb3c80a51
    fingerprint_components:
      contract: 2b5986489b1940817f5ff92fbef32d89847aba35859ad0a904d0fe152ac0c262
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
      - symbol_id: SYM-proof-polarity-backfill-code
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
      test_id: TEST-proof-polarity-backfill-code
      pattern:
        symbol_id: SYM-migrate-polarity-backfill-code
        type: string
        value: polarity_value_backfill
    certificate_digest: 075b5c0067bd525e992e3edfee4f6f047e0de071cc5e27f22fb78ccb8c8b324c
    claim_bindings:
      - claim_key: CLAIM-9D5492D92C96C6BA
        requirement_id: REQ-cli-schema-migration-codes
        fact_id: FACT-polarity-backfill-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: polarity_value_backfill
---
Proves that the polarity value backfill code shall be polarity_value_backfill, against the code Kibi reads at ingest.