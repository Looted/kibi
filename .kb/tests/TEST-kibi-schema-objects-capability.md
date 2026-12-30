---
title: Plugin SDK schema objects tests
status: active
sourceFile: packages/plugin-sdk/tests/schema-objects.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-25T21:38:00.283Z'
verification_scope: end_to_end
id: TEST-kibi-schema-objects-capability
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-sdk-schema-objects
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-379f29c358e643be3b5aca3c
    test_id: TEST-kibi-schema-objects-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: adfa48e4a90e5a8935cb43de1a3611633f8afc68b52158a7133454e8a888f931
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T04:43:57.701Z'
    finished_at: '2026-12-30T04:43:57.899Z'
    artifact_digest: 44cc866bdb4d84dd2c23bb1b3c288c3d4a92ac99acc417b3f12dd97fbd07841e
    contract_hash: 66f76baddc53f84b18ff896df7db2e9272d5007bd4e1c72513c634f94109af6a
    binding_hash: 88bb45222d29d4ecac84f39bbdc401025cca1f6d67ebf8c1e8ccd39a257099eb
    fingerprint: c6206354a07f40294e41b1687281119837e899606233184fc31bcdc64d013eb7
    fingerprint_components:
      contract: 66f76baddc53f84b18ff896df7db2e9272d5007bd4e1c72513c634f94109af6a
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
      - symbol_id: SYM-test-plugin-sdk-schema-objects
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Validates the capability, the kibi.schemas configuration and the snapshot result through the plugin SDK's public functions.