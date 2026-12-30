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
    receipt_id: PR-42b7b7ffa4e031ef6b5142a1
    test_id: TEST-capability-provider-not-consulted
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:27:18.619Z'
    finished_at: '2026-12-30T21:07:09.168Z'
    artifact_digest: d250ceda40ff15b42ded8fe3b42473be02745bb781c5a57651c3412b5b5497ee
    contract_hash: e3614a734329ec729c3ae1b37228347a3bde3b399b3c4f6c8b31a5ee1f906b5d
    binding_hash: 720d9657d4cb98f574899b7d08b88ff4001dc9f558ef048bdb5c00f4fa825888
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
