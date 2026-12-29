---
title: A governing statement is shown whole up to 1,200 characters, a longer one cut with a marker
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - answer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-answer-statement-length
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T11:18:56.139Z'
id: TEST-search-answer-statement-length
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a4e2d42f14ddd541678740d8
    test_id: TEST-search-answer-statement-length
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:24.345Z'
    finished_at: '2026-12-29T19:03:22.235Z'
    artifact_digest: fd79094cfb26ea3ec38ca232734a657e6fdb92993a566bf8c4db37ae0d09221e
    contract_hash: f647307d6e808573af25411d85d7e7a29773989a1737fab0319ec77adb92c0e1
    binding_hash: ee6334ca50c6720307ef1d7307ab3200d4783952475ef3226cf0229e8f9ded36
    fingerprint: 5bece9d831a4de25c6cf8bb66cf252bb49f16a82f1e015a528d17ac5176f8824
    fingerprint_components:
      contract: f647307d6e808573af25411d85d7e7a29773989a1737fab0319ec77adb92c0e1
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
      - symbol_id: SYM-test-search-answer-statement-length
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-answer-statement-length: a governing statement of up to 1,200 characters reaches the answer whole, a longer one is cut with a marker naming the kb_query call, and packages/cli/tests/search-answer.test.ts holds the cases.