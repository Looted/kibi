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
    receipt_id: PR-edca798c07dc7788d01bc48e
    test_id: TEST-cut-reason-keeps-closing-sentence
    scope: end_to_end
    outcome: passed
    code_snapshot: 612f26a0c0479d4450276d9fb9985cc552848027c072bbf7e563844b693ee388
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:30:08.275Z'
    finished_at: '2026-12-31T02:35:56.947Z'
    artifact_digest: 6c225ce6efb8b5316a6257f8e62e7bed363d901e2059752649cfc83dae7b04f6
    contract_hash: 94c5a90ee782dc8b573e0a960f441e57743b521e720b722c7c6ec25afb3ea8c9
    binding_hash: 13b51489893fad4f65906451fd60f73af819822b57517075dfc7c5a25f9dc2e1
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