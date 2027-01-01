---
title: The default telemetry endpoint shall be https://eu.i.posthog.com, by a regex proof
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
    - symbol_id: SYM-proof-telemetry-default-host
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-default-telemetry-host
  proves:
    - CLAIM-55E465F9B137434C
origin:
  kind: agent
  recorded_at: '2026-10-29T16:27:15.102Z'
id: TEST-proof-telemetry-default-host
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-060be784c861f8c86aba7ab6
    test_id: TEST-proof-telemetry-default-host
    scope: unit
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:22:03.068Z'
    finished_at: '2027-01-01T11:29:04.612Z'
    artifact_digest: 3b63c7ba3ef0165160687db23e0c952cf9e5487dbd090efdca373f42d829bacd
    contract_hash: 60e449556169b090aa983d94f7285b37f8fadd586aebe78a4b3d12fbe2fee6ca
    binding_hash: e2db38bb86ed4817177233d7ba91275c0672c2ce4e2b7f40110dbdf0425ada48
    fingerprint: 5931990bbf3191b186eb4802c277d131fafa036622c0f52ccbc502c3d9403c63
    fingerprint_components:
      contract: 60e449556169b090aa983d94f7285b37f8fadd586aebe78a4b3d12fbe2fee6ca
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
      - symbol_id: SYM-proof-telemetry-default-host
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
      test_id: TEST-proof-telemetry-default-host
      pattern:
        symbol_id: SYM-const-default-telemetry-host
        type: string
        value: https://eu.i.posthog.com
    certificate_digest: 17cd472c4a13274cb1cd2f3b6cc6f8ac8e1e6907c7cac489db7701d7ba2d6b20
    claim_bindings:
      - claim_key: CLAIM-55E465F9B137434C
        requirement_id: REQ-kibi-telemetry-automation-keys
        fact_id: FACT-telemetry-default-host
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: https://eu.i.posthog.com
---
Proves that the default telemetry endpoint shall be https://eu.i.posthog.com, against the code Kibi reads at ingest.