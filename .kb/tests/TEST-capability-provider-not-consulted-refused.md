---
title: A provider cannot vanish from the answer or leak its secret through its failure
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-provider-not-consulted-refused
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T12:39:51.410Z'
id: TEST-capability-provider-not-consulted-refused
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-05785e43f8668331a3b525b5
    test_id: TEST-capability-provider-not-consulted-refused
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:38:25.697Z'
    finished_at: '2026-12-30T16:21:47.490Z'
    artifact_digest: 8e6542cdc92dc19321a47b827a444402d703a9e6e20d8925d064eb4839a46cd1
    contract_hash: 2fa3cf063ecbd5c51e31126b8a0945a76b966db82d03c36ab3fe744473f1a565
    binding_hash: 2d63711e9c94c47604a7d72bcdd6345e642d01881c47d654cf3f209cfea08685
    fingerprint: 4383acddaf650eb756b58e84dc14834ce9c6d3608e4ea24e9d895fd5907f9911
    fingerprint_components:
      contract: 2fa3cf063ecbd5c51e31126b8a0945a76b966db82d03c36ab3fe744473f1a565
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
      - symbol_id: SYM-test-provider-not-consulted-refused
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Spawned CLI JSON routes (semantic-advisor, model-requirement) against installed providers that quote their secret in their failure.