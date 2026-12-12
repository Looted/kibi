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
    receipt_id: PR-ac23c7d5d5f33d43f8b1c2d6
    test_id: TEST-search-decision-answers
    scope: end_to_end
    outcome: passed
    code_snapshot: e17b0713817dd220d908875ec8b97d919b52ae55e0ee0698b1c2067c251d07f1
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T22:42:00.249Z'
    finished_at: '2026-12-11T22:42:30.894Z'
    artifact_digest: 02813dcf26a6959e0c32b0d3db2ceff55b86256bd8f3fc764dcb44b3fba726ef
    contract_hash: f56e1317d792f9ff46697b3cc56e44fbd9c61a0d2757ee904fd5d11857e82f67
    binding_hash: fc2700671a31387d4ecfb6f4fd0d42adccc865a83bc408a9332536e3e5ab4f7c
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