---
title: Decision search answers tests
status: passing
priority: must
tags:
  - search
  - retrieval
  - cli
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-11-25T19:26:31.863Z'
id: TEST-search-decision-answers
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-decision-answers
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-92fc322e3d2b1f6ce95bf4da
    test_id: TEST-search-decision-answers
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: f56e1317d792f9ff46697b3cc56e44fbd9c61a0d2757ee904fd5d11857e82f67
    binding_hash: 5c7fd7afd86f1e76b0233c14c8a20dc9189974f71241c4bbfe6baae738a584a5
    fingerprint: 8b9a344326edcf66c32c64638a366276994d7b802dd94037f5b3373e772fadc3
    fingerprint_components:
      contract: f56e1317d792f9ff46697b3cc56e44fbd9c61a0d2757ee904fd5d11857e82f67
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
      - symbol_id: SYM-test-search-decision-answers
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/decision-corpus.test.ts (the corpus read from the authored .kb files: entities, bodies, links, relationship shards and symbols, the per-file cache and unreadable files), packages/cli/tests/decision-search.test.ts (decision cards from the question's words, the fused meaning ranking and the meaning list, folded decisions seeding the answer, the recorded limits, type filters, paging and weak questions), packages/cli/tests/public-mutation/operations/discovery-search.mutation.test.ts (kb_search over decisions and typed rows: the card rows, the answer layer from covering cards only, the weak note and next steps, the meaning analysis and an unavailable provider) and, through the built CLI, packages/cli/tests/consumer/search-answer-layer.test.ts and packages/cli/tests/consumer/search-closed-requirements.test.ts.

A false pass would be a fixture whose every question is covered by its first card, so a weak answer and its uncovered words are never exercised.