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
    receipt_id: PR-d6d4a02b8132543e3e430db7
    test_id: TEST-kibi-engine-rpc-forwarding
    scope: end_to_end
    outcome: passed
    code_snapshot: bc9034026c9a25e0b6ee593c7a423bfa17697ff013d48d4ab884f28ddaeb7ece
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T09:09:47.862Z'
    finished_at: '2026-12-23T09:09:54.091Z'
    artifact_digest: 3e37fd37a79f11424dc80aacf76d2f35e92132e812f242f2feb3fb8fc3126750
    contract_hash: ebfb469fb91ab5c424cb79f12942a882353ffda45a9476c52347ec215e6dfc34
    binding_hash: bfc0e4a7f070b5f9ab0d86f4546c42c342ccfd1d3d95dbe79b7cec2a11930874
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