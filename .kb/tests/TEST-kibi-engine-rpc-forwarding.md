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
    receipt_id: PR-3a79573de570866dadcfb4a1
    test_id: TEST-kibi-engine-rpc-forwarding
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: ebfb469fb91ab5c424cb79f12942a882353ffda45a9476c52347ec215e6dfc34
    binding_hash: db8594010c84a540a794035565a6cd44d7c59dfa54330d9b54becb6a06891554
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