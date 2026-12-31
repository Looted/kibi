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
    receipt_id: PR-48b0ae5a820f866ca015756e
    test_id: TEST-kibi-engine-rpc-forwarding
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: ebfb469fb91ab5c424cb79f12942a882353ffda45a9476c52347ec215e6dfc34
    binding_hash: 48fc240522f43ec2fcd2fe6adfb2c5ffe711d5d8112c7cab7c20c52f7ddbe8ea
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