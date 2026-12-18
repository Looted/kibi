---
title: A proof receipt outcome shall be passed, failed, errored, cancelled, skipped, timed_out or interrupted, by an exhaustive proof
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
    - symbol_id: SYM-proof-proof-receipt-outcomes
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-proof-receipt-outcomes
  proves:
    - CLAIM-C7F57251FDD48ED8
origin:
  kind: agent
  recorded_at: '2026-10-28T10:57:49.557Z'
id: TEST-proof-proof-receipt-outcomes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-84185b06dbcb370afa43808e
    test_id: TEST-proof-proof-receipt-outcomes
    scope: unit
    outcome: passed
    code_snapshot: 3549f78f496046bf99292ac1f4f5891fe1a7b898b25b435538719078b02c5125
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T12:04:54.447Z'
    finished_at: '2026-12-18T12:04:54.605Z'
    artifact_digest: 79fde46e8a6bf16da0ec8de8c849d32fa68a93fac9f9f7ae14092821b08cf9b7
    contract_hash: 37cf90aab72c9456eacd36eab72fb45933e39d472bffff1932a4610ca6e37d98
    binding_hash: 3f0d9d491b08c9dda08d71cf0fdbc3816a604b1e8d449882caff984c2ef3e0fc
    fingerprint: 1ac3748a7063dedfb68399bdb8a939c9437b7496887a61fd28a1ee6261d0261c
    fingerprint_components:
      contract: 37cf90aab72c9456eacd36eab72fb45933e39d472bffff1932a4610ca6e37d98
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
      - symbol_id: SYM-proof-proof-receipt-outcomes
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
      test_id: TEST-proof-proof-receipt-outcomes
      domain:
        symbol_id: SYM-proof-receipt-outcomes
        members:
          - passed
          - failed
          - errored
          - cancelled
          - skipped
          - timed_out
          - interrupted
      results:
        - member: passed
          outcome: passed
        - member: failed
          outcome: passed
        - member: errored
          outcome: passed
        - member: cancelled
          outcome: passed
        - member: skipped
          outcome: passed
        - member: timed_out
          outcome: passed
        - member: interrupted
          outcome: passed
    certificate_digest: b0c9d674f3884f5cd13ea2599c5729ef0db6359926c524bf15bcc5699ad08f41
    claim_bindings:
      - claim_key: CLAIM-C7F57251FDD48ED8
        requirement_id: REQ-kibi-claim-bound-proof-settings
        fact_id: FACT-proof-receipt-outcomes
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - cancelled
            - errored
            - failed
            - interrupted
            - passed
            - skipped
            - timed_out
---
Proves that a proof receipt outcome shall be passed, failed, errored, cancelled, skipped, timed_out or interrupted, against the code Kibi reads at ingest.