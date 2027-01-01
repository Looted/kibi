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
    receipt_id: PR-ebb78d61260b93ea5fd0942a
    test_id: TEST-supersede-leaves-no-link-to-superseded
    scope: end_to_end
    outcome: passed
    code_snapshot: d1a85542a5c624c2671bd7fe16ba5902a7d57c93b29381ca5441e8a1610ac97b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:46:58.363Z'
    finished_at: '2027-01-01T06:04:39.235Z'
    artifact_digest: c4a0157b7510c743422cad870417f6acdc632b0ac29e41122d8ae37c18f0cce8
    contract_hash: 73620b380ea0bc912f38e90be94d550cc58263411322960b93c6e32bc209b3d1
    binding_hash: 3bd4764a9609ee56da6ae5d573cf7c9a724ddaa2bc8bdfa72a707473ba59bae4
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