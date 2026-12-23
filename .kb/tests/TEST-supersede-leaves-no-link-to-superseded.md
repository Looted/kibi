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
    receipt_id: PR-18661c6af024466c8814448d
    test_id: TEST-supersede-leaves-no-link-to-superseded
    scope: end_to_end
    outcome: passed
    code_snapshot: 3ab396a00e21f82cab72372e782768b8b392e1fedf516b4a48d2bd111a304e2e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-23T21:55:32.744Z'
    finished_at: '2026-12-23T21:56:48.366Z'
    artifact_digest: 421dbb8747e104ad3d4850d91c596c0dd3fb39e1b482c05e722abd7a0a2ac55c
    contract_hash: 73620b380ea0bc912f38e90be94d550cc58263411322960b93c6e32bc209b3d1
    binding_hash: 10ebbfe80aaaa6b9cd86f5f34106c4658504ba99a21a0df95aed181c291cc92c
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