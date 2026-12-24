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
    receipt_id: PR-85898a51bf52b35887ff207b
    test_id: TEST-prolog-rpc-entity-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: 689234f1c9781af44b70b83a2308dfa8c4dc08eb9587f81d25ef54ad41556546
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T09:09:01.509Z'
    finished_at: '2026-12-24T09:09:02.259Z'
    artifact_digest: 0129e83a32cf3a816b97d099cce22b4717bc39977a71931b0e5d558fab68d1b2
    contract_hash: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
    binding_hash: b533f0f51771159cd55b2e8a33a4d395b6dce39db6b38e013378daae3bbab22c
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