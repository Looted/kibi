---
title: Cursor lane qualification, gating, and usage errors
status: passing
verification_scope: end_to_end
verification_perspective: internal
id: TEST-skillopt-cursor-compat
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-cursor-plugin-launcher
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6dcc4f66ed482da267fa289f
    test_id: TEST-skillopt-cursor-compat
    scope: end_to_end
    outcome: passed
    code_snapshot: 07a169a292bfeb62d10822de07e303110bbd62810d2ee870fe772a9c32683ae3
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T08:23:18.784Z'
    finished_at: '2026-12-25T08:23:20.178Z'
    artifact_digest: 6f72c5671242b78afb39cd0ca5eea4d1f64d1139c1fbb09f0496364713fb3675
    contract_hash: 0aac345636937bdd9ce5c4e2aa8db27285162f421f307d69df3fbd66ad5fbe68
    binding_hash: 15c79a948fd627504dcd8cd4d6e5e7a4a37ec59ad94de13eac2b1c67fe128bea
    fingerprint: 6c65d7222ec22bd95e3fe85dced1940edecb8f0713acff4ec85e019186ac8b29
    fingerprint_components:
      contract: 0aac345636937bdd9ce5c4e2aa8db27285162f421f307d69df3fbd66ad5fbe68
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
      - symbol_id: SYM-e2e-cursor-plugin-launcher
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 5): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
---

## Context
This checks strict argument parsing, the qualification gate, the absolute floors (zero security failures, mean ≥ 70, hard-pass rate ≥ 0.5) and usage errors.
