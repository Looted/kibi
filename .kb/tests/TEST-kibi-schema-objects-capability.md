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
    receipt_id: PR-aff8a99fad8929460cbae980
    test_id: TEST-kibi-schema-objects-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:37:41.998Z'
    finished_at: '2026-12-29T18:19:42.941Z'
    artifact_digest: 8c5d43ee9d3832325e2f1d9cb13f9211beb3d086f765f7bd306c940f3712eb97
    contract_hash: 66f76baddc53f84b18ff896df7db2e9272d5007bd4e1c72513c634f94109af6a
    binding_hash: 1f6e524208f01a6e72c4d8cdcfd5c93928a1137d53c081da39d9ec3a33f56d57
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