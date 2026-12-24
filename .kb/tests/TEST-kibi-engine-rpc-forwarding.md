---
title: Engine RPC forwarding test
status: active
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-engine-rpc-forwarding
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T04:42:20.615Z'
id: TEST-kibi-engine-rpc-forwarding
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ac7b07eeb658b7ba2525c35a
    test_id: TEST-kibi-engine-rpc-forwarding
    scope: end_to_end
    outcome: passed
    code_snapshot: 6b5717920bae60ae604e5998151cd9230c77347290eb6080e0ea143418cfff76
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T03:22:22.460Z'
    finished_at: '2026-12-24T03:22:27.998Z'
    artifact_digest: 295320fcd6188d2b3be964e0fb68f6a45ef5068ce967a5f8442989b9ad4c3844
    contract_hash: ebfb469fb91ab5c424cb79f12942a882353ffda45a9476c52347ec215e6dfc34
    binding_hash: 22afde33b600acebeccabbc12c1e87ccccb2c5cf0a4c2a3074ff2959a218d2d4
    fingerprint: f6b45399699b1ec58d9a5a25ca7110f101e615368a49d5d6ccb65b215e3cee23
    fingerprint_components:
      contract: ebfb469fb91ab5c424cb79f12942a882353ffda45a9476c52347ec215e6dfc34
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
      - symbol_id: SYM-test-kibi-engine-rpc-forwarding
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Starts the engine daemon with the built CLI, asks it for a typed read, then calls every method it lists that is not a read, plus shutdown and an unknown method, and checks each is refused and nothing was written.