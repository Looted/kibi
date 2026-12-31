---
title: A proof run attempts status shall be complete or unavailable, by an exhaustive proof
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
    - symbol_id: SYM-proof-attempts-status
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-attempts-status-2
  proves:
    - CLAIM-90AD356D3D051F57
origin:
  kind: agent
  recorded_at: '2026-10-28T17:48:52.175Z'
id: TEST-proof-attempts-status
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9a21bbf172c0811e17242b76
    test_id: TEST-proof-attempts-status
    scope: unit
    outcome: passed
    code_snapshot: 1f9f3f1b851e9e39c43f2339d14b0283060e14a838ec7fdfa7ab61db8d52ba2f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T08:25:15.290Z'
    finished_at: '2026-12-31T08:35:19.092Z'
    artifact_digest: b4f95c919f3f69bc9364332c620da78e60cf15918d042305bb1e0b7ff0d897f4
    contract_hash: 4501b5ecd381730129d9853999a73faacda36c70d632ce94ed00a9788f8362a4
    binding_hash: 378fb09fee7d4662f021779a4c0375ab8c6f54a5d84e076dcef1ffc12a3bdc9a
    fingerprint: 163d8f2229e3523df50814ccc1ab56c4e661d4c935e9112c0cb1e4ac9225ec13
    fingerprint_components:
      contract: 4501b5ecd381730129d9853999a73faacda36c70d632ce94ed00a9788f8362a4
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
      - symbol_id: SYM-proof-attempts-status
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
      test_id: TEST-proof-attempts-status
      domain:
        symbol_id: SYM-attempts-status-2
        members:
          - complete
          - unavailable
      results:
        - member: complete
          outcome: passed
        - member: unavailable
          outcome: passed
    certificate_digest: e800e08f82f58060c6104aa514992ec9b8c22f454238d5bb8f42fdad58270de5
    claim_bindings:
      - claim_key: CLAIM-90AD356D3D051F57
        requirement_id: REQ-kibi-proof-result-vocabulary
        fact_id: FACT-attempts-status
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - complete
            - unavailable
---
Proves that a proof run attempts status shall be complete or unavailable, against the code Kibi reads at ingest.