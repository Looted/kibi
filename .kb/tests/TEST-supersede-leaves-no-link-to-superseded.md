---
title: An applied supersede plan leaves no link to the superseded requirement
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - supersede
text_ref: packages/cli/tests/consumer/supersede.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-supersede-leaves-no-link-to-superseded
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T15:03:19.709Z'
id: TEST-supersede-leaves-no-link-to-superseded
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2beff2db2ff1c8b7382eae86
    test_id: TEST-supersede-leaves-no-link-to-superseded
    scope: end_to_end
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:37:41.998Z'
    finished_at: '2026-12-29T18:19:42.941Z'
    artifact_digest: 8c5d43ee9d3832325e2f1d9cb13f9211beb3d086f765f7bd306c940f3712eb97
    contract_hash: 73620b380ea0bc912f38e90be94d550cc58263411322960b93c6e32bc209b3d1
    binding_hash: 4a8d406c7206129c78fdd6c70ec060e11a5514c8c9530f878c6c2b9dacdfbb30
    fingerprint: 9f7ceff8150d5010b77620939f9a170f1218ba719b24f8fff4cf5223692c40fd
    fingerprint_components:
      contract: 73620b380ea0bc912f38e90be94d550cc58263411322960b93c6e32bc209b3d1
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
      - symbol_id: SYM-test-supersede-leaves-no-link-to-superseded
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that after kibi supersede applies a plan, no symbol, scenario or test links to the superseded requirement in the store, the relationship shards, the symbol manifest or the authored documents, except a link the input names in keep, and that a link nothing moves or keeps blocks the plan.