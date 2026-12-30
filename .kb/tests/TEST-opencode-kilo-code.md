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
    receipt_id: PR-9fefa0f546a5f90f764ceb77
    test_id: TEST-opencode-kilo-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 9a026869e70f902d152af7cf5ef3b82071babce1f97fd54646447fb3d3c70beb
    binding_hash: 3d586c49e286596f479e62c9e3da78db77f460360a947ca481d50070973939d7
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