---
title: The latest Kibi signoff HTML view file shall be .kb/briefs/signoff/latest.html, by a regex proof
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
    - symbol_id: SYM-proof-signoff-latest-html
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  proves:
    - CLAIM-AA3C3D26C6085FD5
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-latest-html
origin:
  kind: agent
  recorded_at: '2026-10-30T19:41:19.891Z'
id: TEST-proof-signoff-latest-html
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5d8a4db9ad4ffb5ae70cca41
    test_id: TEST-proof-signoff-latest-html
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: e6ea840967790183d14fbb5aa6b11fe8f6fb1e8989e1028d181d3e75ddb253e7
    binding_hash: ce7f80c033fcabdf451719a2ba59c589fbcbaed435740d9c4ef707a505b25f55
    fingerprint: 987aec72a3d2c9e099275a61b6ec714553264cb577f406b56d6ba0f832b6fec1
    fingerprint_components:
      contract: e6ea840967790183d14fbb5aa6b11fe8f6fb1e8989e1028d181d3e75ddb253e7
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
      - symbol_id: SYM-proof-signoff-latest-html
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
      test_id: TEST-proof-signoff-latest-html
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-latest-html
        type: string
        value: .kb/briefs/signoff/latest.html
    certificate_digest: a573bfd72b2a28a3b8b42302afcbba24e245c7cf0f64fe258fbc9db8da9a91ec
    claim_bindings:
      - claim_key: CLAIM-AA3C3D26C6085FD5
        requirement_id: REQ-signoff-latest-views
        fact_id: FACT-signoff-latest-html
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/briefs/signoff/latest.html
---
Proves that the latest Kibi signoff HTML view file shall be .kb/briefs/signoff/latest.html, against the code Kibi reads at ingest.