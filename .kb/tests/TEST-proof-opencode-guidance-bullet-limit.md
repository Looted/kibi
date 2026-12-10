---
title: An OpenCode Kibi guidance block shall hold at most 5 bullets, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-opencode-guidance-bullet-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  proves:
    - CLAIM-E09239D150DB56C0
  value_source:
    - symbol_id: SYM-const-opencode-max-bullets
origin:
  kind: agent
  recorded_at: '2026-10-30T19:41:52.952Z'
id: TEST-proof-opencode-guidance-bullet-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-221427d1e707adb40bf44a41
    test_id: TEST-proof-opencode-guidance-bullet-limit
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: a4f7dfdd4f7da7571aee653ecc645d8d1566ec7bdb2d99632ba8874f228e4a29
    binding_hash: 9379b457833b7691f0b69f98ced4828ce1b398209501ddb600b892d19c176cae
    fingerprint: 38af5008907ca9ed4bcc9ce03a1aaac7c06844b59cd15cb5989d522e361087d9
    fingerprint_components:
      contract: a4f7dfdd4f7da7571aee653ecc645d8d1566ec7bdb2d99632ba8874f228e4a29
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
      - symbol_id: SYM-proof-opencode-guidance-bullet-limit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-opencode-guidance-bullet-limit
      variable: bullet_limit
      value_type: int
      assumptions:
        - operator: eq
          value: 5
      claim:
        operator: eq
        value: 5
    certificate_digest: f0fd9ff69c5c18cbb3bbac96d451798acb8ac2b22f5f8611c12ce549648c3e0c
    claim_bindings:
      - claim_key: CLAIM-E09239D150DB56C0
        requirement_id: REQ-opencode-guidance-bullet-limit
        fact_id: FACT-opencode-guidance-bullet-limit
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 5
          value_type: int
          variable: bullet_limit
---
Proves that an OpenCode Kibi guidance block shall hold at most 5 bullets, against the code Kibi reads at ingest.