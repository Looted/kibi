---
title: kb_search meaning ranking tests
status: passing
tags:
  - search
  - plugins
priority: should
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-search-hints-host
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-29T19:18:51.778Z'
id: TEST-kibi-search-hints-host
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-eb84feefc89d902cc7a79d23
    test_id: TEST-kibi-search-hints-host
    scope: end_to_end
    outcome: passed
    code_snapshot: 64d8c0960710322470f1a24fa08a9638a96aa23eef740f2d04855ff1314dd359
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T23:55:40.958Z'
    finished_at: '2026-12-20T00:36:36.159Z'
    artifact_digest: 8cdb424b5c02871cf5c9b2deaaa5a9ae4a2952bc3a1f15199729985632329979
    contract_hash: 4f0dd1922bf5b05bf8986aaf0c245d881c31a7168a487695adb2928c9dd93487
    binding_hash: d1a59337217fdc6e2fe392240dd7b421b77ecccbced102543bd3523435a3cf92
    fingerprint: 2af39c1ddc2e600fac4cd39effc728dca8240393b637fcfd3d696653defcc141
    fingerprint_components:
      contract: 4f0dd1922bf5b05bf8986aaf0c245d881c31a7168a487695adb2928c9dd93487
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
      - symbol_id: SYM-test-kibi-search-hints-host
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
CLI tests for the meaning ranking of kb_search: replace and shadow composition, a throwing, invalid or late provider giving no scores and a diagnostic, the operation allowlist, the provider's first and warm time budgets and its per-workspace cache directory (packages/cli/tests/search-hints.test.ts), and decision search fusing the provider's scores, crediting each decision with its linked scenarios, tests and assumed facts and listing the closest decisions that are not cards (packages/cli/tests/decision-search.test.ts), with kb_search answers with a provider, without one and with one that cannot load.