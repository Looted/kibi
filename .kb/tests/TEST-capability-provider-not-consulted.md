---
title: A provider that was not consulted is named on the CLI route and by every composition
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-provider-not-consulted-cli
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T09:23:25.822Z'
id: TEST-capability-provider-not-consulted
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1306251917596832302f094d
    test_id: TEST-capability-provider-not-consulted
    scope: end_to_end
    outcome: passed
    code_snapshot: 4bbb5ac843923f2458ed8ef26adf79a6d9f3a9c0fba1ba10c3a33cd6efdb6d20
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T12:51:51.913Z'
    finished_at: '2026-12-25T12:51:55.351Z'
    artifact_digest: 8ddc0c73b6bf939777b8c22b7a6170477cbb41557ffeb72ab83117bf75d1b469
    contract_hash: e3614a734329ec729c3ae1b37228347a3bde3b399b3c4f6c8b31a5ee1f906b5d
    binding_hash: 175f1331bea6e9c233ea4b8a024a2bb9e134c5f004b89c0ce36153c4538229ce
    fingerprint: e5820022d8b764623f8b35a2f48a05798a40996629ef9c192f02f74892d36de7
    fingerprint_components:
      contract: e3614a734329ec729c3ae1b37228347a3bde3b399b3c4f6c8b31a5ee1f906b5d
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
      - symbol_id: SYM-test-provider-not-consulted-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Spawned CLI JSON route test of an activated Jev plugin without its key (model-requirement, semantic-advisor, doctor), and unit tests of every reason in each composition.
