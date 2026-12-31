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
    receipt_id: PR-c30a9db838b0a0e9f8aff523
    test_id: TEST-kibi-schema-objects-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: f5010067733ad5b0dc319941b54dc44aa5cd0472e746629ecc438a7b4488f231
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:51:40.819Z'
    finished_at: '2026-12-31T01:51:40.987Z'
    artifact_digest: 12be728cf59268a8558299411d7a84a578cfa40a9759400135ca6d81c0daec34
    contract_hash: 66f76baddc53f84b18ff896df7db2e9272d5007bd4e1c72513c634f94109af6a
    binding_hash: ffa883e6310a9b971c0d3272d17704fff9838e3180d9bdb7889095715f008407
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