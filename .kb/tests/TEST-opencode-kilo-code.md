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
    receipt_id: PR-b2a1a12a1a426e7641ab6b40
    test_id: TEST-opencode-kilo-code
    scope: end_to_end
    outcome: passed
    code_snapshot: dfc212d35b01965675bde5db7ace3b86f81082b68edfb79e11282176a1650e55
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T05:17:43.261Z'
    finished_at: '2026-12-25T05:17:43.426Z'
    artifact_digest: 2fa37fff28370ce7d9d3df783360e4e62d3fa560a6a743ff1e31dcb9f96a62ce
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