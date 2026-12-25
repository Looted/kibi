---
title: The OpenCode plugin knows a v1 load across package copies and reads Kilo configuration
status: passing
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-25T01:40:39.161Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-opencode-kilo-code
      target: default
  success_policy: all_required_first_attempt
id: TEST-opencode-kilo-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-735336a629269d531458af69
    test_id: TEST-opencode-kilo-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a2d9efd86ac4117517c89b31caf46b8d2bf1b8839f13490c4a9d7a30ed2fd8
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:11:59.500Z'
    finished_at: '2026-12-25T02:11:59.664Z'
    artifact_digest: 4f2b95632e0a5ac51825cb4833e6fac5cfb13a5a18889fdb959b80ce18c545c0
    contract_hash: 9a026869e70f902d152af7cf5ef3b82071babce1f97fd54646447fb3d3c70beb
    binding_hash: ab6d976fcd6d1b60016ffe9b4ae2710d261610aec1dfd441a361ffbb4af3c48d
    fingerprint: 8bf7a6a5b65e57aca2c93fe6dcdfebbead4489c9253dba9222c1a8dc6dd137ef
    fingerprint_components:
      contract: 9a026869e70f902d152af7cf5ef3b82071babce1f97fd54646447fb3d3c70beb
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
      - symbol_id: SYM-test-opencode-kilo-code
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification is `packages/opencode/tests/load-state.test.ts` (the v1 mark seen by a second module instance) and the `a Kilo Code configuration` suite of `packages/opencode/tests/auto-update.mutation.test.ts`.