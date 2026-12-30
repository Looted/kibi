---
title: 'Concurrent live source-mutation writers wait: half-written owner records, separate brief missing-owner windows and another user holder pid are not recovery states'
status: passing
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-29T10:33:37.359Z'
id: TEST-source-mutation-lock-concurrent-writers-wait
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-workspace-mutation-lock-concurrent-writers
      target: default
    - symbol_id: SYM-test-cli-concurrent-source-lock
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8588a8ce2f48daf0a357516d
    test_id: TEST-source-mutation-lock-concurrent-writers-wait
    scope: end_to_end
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: dbc517707f67dccc536283b39156cb59d476d0fa5c8ba42d30bb7dccd3f421a9
    binding_hash: 7befa9f780798ea7351755e5c2352aeac117483684f441800cf7655a307b641d
    fingerprint: ecfe8ad0a505feecf6c16beb23997cc2b589898e249544cbcd9566728b34a2aa
    fingerprint_components:
      contract: dbc517707f67dccc536283b39156cb59d476d0fa5c8ba42d30bb7dccd3f421a9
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
      - symbol_id: SYM-test-workspace-mutation-lock-concurrent-writers
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-cli-concurrent-source-lock
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Why: concurrent kb_upsert calls could answer with a false recovery-required error against a live lock. Recorded by an agent while fixing that defect. The tests are packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts (waiting on another live writer, publishing the owner record) and packages/cli/tests/commands/concurrent-source-lock.test.ts.