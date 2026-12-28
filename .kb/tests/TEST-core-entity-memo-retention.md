---
title: Entity property memo retention test
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:44.837Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-core-entity-memo-retention
      target: default
  success_policy: all_required_first_attempt
id: TEST-core-entity-memo-retention
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-54e02a54e563b8812cb2a0fd
    test_id: TEST-core-entity-memo-retention
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:01:58.922Z'
    finished_at: '2026-12-26T09:01:59.358Z'
    artifact_digest: 70c4f35429ac9176e0e95282096325ff67891c1fd89f8e51f5844d69fd5210b4
    contract_hash: 86c9da72bdd1171f203858f66ed90435f7e64b92e2a7c3556127b9e84d74475d
    binding_hash: c6e6fab5489dcfd0efacaedc09223cdf70dfbca56f3a5657fd1ab334186de9c2
    fingerprint: 38a3bcac5e509d361bb0c1db30ae1bd17c8e1b1703f190621f5a4fff2df2cf10
    fingerprint_components:
      contract: 86c9da72bdd1171f203858f66ed90435f7e64b92e2a7c3556127b9e84d74475d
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
      - symbol_id: SYM-test-core-entity-memo-retention
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Looks up more entities than the bound an earlier memo evicted at, twice, and checks all stay memoized until a write to the graph drops them. A false pass would be a test with fewer entities than any bound. Reason not stated by a requester.