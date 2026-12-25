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
    receipt_id: PR-657cb28c6b5a81867074e874
    test_id: TEST-capability-provider-not-consulted
    scope: end_to_end
    outcome: passed
    code_snapshot: 72379e1d0e925fdb86c1adf46ecb7c938f11a7f42fe3c1a0180761d082fc9401
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T11:08:01.996Z'
    finished_at: '2026-12-25T11:08:05.452Z'
    artifact_digest: fe4e3f0d2c0431dcc1c63ec17df2c007785088bd2dc7509ec6c0298f7c9d3c80
    contract_hash: e3614a734329ec729c3ae1b37228347a3bde3b399b3c4f6c8b31a5ee1f906b5d
    binding_hash: 278b165e8336dcf345f59ba3978ecb7304d137401dad4cbf62f5e31f01de3c65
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
