---
title: The latest Kibi signoff JSON view file shall be .kb/briefs/signoff/latest.json, by a regex proof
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
    - symbol_id: SYM-proof-signoff-latest-json
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  proves:
    - CLAIM-E4E917F697A7045C
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-latest-json
origin:
  kind: agent
  recorded_at: '2026-10-30T19:41:03.061Z'
id: TEST-proof-signoff-latest-json
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2ce11dc94ad0459cf2225c92
    test_id: TEST-proof-signoff-latest-json
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 1aef053b69f70eb901ddabcb4bdd527046ea219061c4c142198022e278312c41
    binding_hash: cf5c4e34818d12b4ec571f81a53dfc7e61b1a98961ba4b2d36afddf219e43d4a
    fingerprint: 18f3ad03bbfdf78a0f2681148d1e6aef8685b428adffc95cb5def43749850eba
    fingerprint_components:
      contract: 1aef053b69f70eb901ddabcb4bdd527046ea219061c4c142198022e278312c41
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
      - symbol_id: SYM-proof-signoff-latest-json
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
      test_id: TEST-proof-signoff-latest-json
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-latest-json
        type: string
        value: .kb/briefs/signoff/latest.json
    certificate_digest: 1312f0f797e2257043b35cc1f4137062056246782c318bfed880b834a1284165
    claim_bindings:
      - claim_key: CLAIM-E4E917F697A7045C
        requirement_id: REQ-signoff-latest-views
        fact_id: FACT-signoff-latest-json
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/briefs/signoff/latest.json
---
Proves that the latest Kibi signoff JSON view file shall be .kb/briefs/signoff/latest.json, against the code Kibi reads at ingest.