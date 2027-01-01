---
title: RPC entity shape tests
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:35.054Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-prolog-rpc-entity-shape
      target: default
  success_policy: all_required_first_attempt
id: TEST-prolog-rpc-entity-shape
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a3779b7b6cad736f39636e00
    test_id: TEST-prolog-rpc-entity-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
    binding_hash: 97066d554ea0a2c525c802302f088af485c6a6ea65ff49cc83493399368b652d
    fingerprint: f8f8a8c1b8f8989a7d48b21b8b3676513f2e19db51308a3d567891aa56358286
    fingerprint_components:
      contract: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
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
      - symbol_id: SYM-test-prolog-rpc-entity-shape
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Calls the RPC dispatcher on a journaled store: a requirement with several links of one type is returned by get_entity and list_entities with each relationship property as a list of target ids. A false pass would be a test whose entities hold at most one link of each type. Reason not stated by a requester.