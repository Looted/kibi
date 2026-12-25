---
title: The Kibi signoff version shall be kibi.signoff.v1, by a regex proof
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
    - symbol_id: SYM-proof-signoff-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-version
  proves:
    - CLAIM-D7B7229A0D10B31B
origin:
  kind: agent
  recorded_at: '2026-10-28T17:53:19.448Z'
id: TEST-proof-signoff-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-06002ea9164ad44b80c2f9f6
    test_id: TEST-proof-signoff-version
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: b741bea909c1a6c31755732dfcb571e0cc89d53dd5606f118bf851e8d55e956f
    binding_hash: 3128ae6b24359f933741822745d8f84c3076da318a835426306ad16c45538c62
    fingerprint: d304881d77aa33ee292f9bbb3e720769f876d3b4a29a5fb42ebb84e1a99853f1
    fingerprint_components:
      contract: b741bea909c1a6c31755732dfcb571e0cc89d53dd5606f118bf851e8d55e956f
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
      - symbol_id: SYM-proof-signoff-version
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
      test_id: TEST-proof-signoff-version
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-version
        type: string
        value: kibi.signoff.v1
    certificate_digest: 75f2529d2cd71b9f9e8e1438251f902c24d98770c752337cbba8cff60ad154b6
    claim_bindings:
      - claim_key: CLAIM-D7B7229A0D10B31B
        requirement_id: REQ-kibi-signoff-version
        fact_id: FACT-signoff-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.signoff.v1
---
Proves that the Kibi signoff version shall be kibi.signoff.v1, against the code Kibi reads at ingest.