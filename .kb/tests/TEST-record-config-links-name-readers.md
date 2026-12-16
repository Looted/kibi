---
title: A configuration-only requirement write names the functions that read the settings
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
  - symbols
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-record-config-links-name-readers
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T22:46:05.119Z'
id: TEST-record-config-links-name-readers
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f3347e9c7514e1686fbbef7f
    test_id: TEST-record-config-links-name-readers
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: c47ba3febf76ad16935bfb56bec18b97174c9f4e5e76edcdf0f550b04598385f
    binding_hash: d4d95a30eb6ef3162655b8aedca2672149ff210825dcc601dd920f72281a6395
    fingerprint: e3900a59fd07184b79b481285bebd97da9ba7b00cb9ad1ee5b5a72f7e47036d5
    fingerprint_components:
      contract: c47ba3febf76ad16935bfb56bec18b97174c9f4e5e76edcdf0f550b04598385f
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
      - symbol_id: SYM-test-record-config-links-name-readers
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-record-config-links-name-readers in a temporary workspace: the configuration predicate and the reader search name the service functions that read a settings object, tests and configuration files are not readers, and a requirement also linked to code gets no note. A false pass would be a note that names the configuration file itself as a reader.
