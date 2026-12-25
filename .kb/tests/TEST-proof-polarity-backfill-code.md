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
    receipt_id: PR-878eaca3b70adb9407b9f606
    test_id: TEST-proof-polarity-backfill-code
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 2b5986489b1940817f5ff92fbef32d89847aba35859ad0a904d0fe152ac0c262
    binding_hash: 54a37dc58ff46c3e1394b632e51d21199975d9bb02e4b663a2798721b287dcd8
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