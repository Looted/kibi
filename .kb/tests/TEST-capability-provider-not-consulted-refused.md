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
    receipt_id: PR-2bea857ff9561d44d933b5a3
    test_id: TEST-capability-provider-not-consulted-refused
    scope: end_to_end
    outcome: passed
    code_snapshot: 5008b4e536a2ce28fb7f5f8a2cf521040254760bb5a547d78fdc8ef29f2ef9a8
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T13:08:38.800Z'
    finished_at: '2026-12-25T13:08:40.727Z'
    artifact_digest: b5df167545e16fca1789a6045d93d2d62a6f6289383d8f7cead3db48f3976fed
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