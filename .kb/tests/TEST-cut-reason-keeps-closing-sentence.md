---
title: A cut reason keeps its closing sentence
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cut-reason-keeps-closing-sentence
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:28.609Z'
id: TEST-cut-reason-keeps-closing-sentence
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8df6c26f010157d151be67b0
    test_id: TEST-cut-reason-keeps-closing-sentence
    scope: end_to_end
    outcome: passed
    code_snapshot: 423259ea348bf6e43daf1e1d52f352790a8af6d93d4f73aedc15f131bd1ff1b6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T18:35:02.887Z'
    finished_at: '2026-12-08T18:35:03.304Z'
    artifact_digest: 1f7ed209cbc372e3e918e1d541086becf4ff9ed7ed3441930c9b667de7444e0d
    contract_hash: 94c5a90ee782dc8b573e0a960f441e57743b521e720b722c7c6ec25afb3ea8c9
    binding_hash: 1947698d313c60bd8a654e48fa9e766eed8257bed26100f57ed7794299a58235
    fingerprint: 1483c082216eae857211362e736225f46a82ece41a7a8491b1c5215d214526ec
    fingerprint_components:
      contract: 94c5a90ee782dc8b573e0a960f441e57743b521e720b722c7c6ec25afb3ea8c9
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
      - symbol_id: SYM-test-cut-reason-keeps-closing-sentence
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-cut-reason-keeps-closing-sentence: the hook Why line and the kb_search answer's reason and ADR excerpt keep the opening sentences that fit, an ellipsis and the closing sentence, within the limit, and fall back to clipping when not even one opening sentence fits.