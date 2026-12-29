---
title: 'Concurrent live source-mutation writers wait: half-written owner records, separate brief missing-owner windows and another user holder pid are not recovery states'
status: passing
verification_scope: integration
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
    receipt_id: PR-4fcdf989119926eea228e044
    test_id: TEST-source-mutation-lock-concurrent-writers-wait
    scope: integration
    outcome: passed
    code_snapshot: 9ebe89ea529c9fedf7c0e3b8ab264afae31ea412f03348d8b83f2e7a380dfe08
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T11:42:34.425Z'
    finished_at: '2026-12-29T11:42:52.712Z'
    artifact_digest: 6a1777e4a2fc928b6368d647fe0c878c92172e9998608ec02cbb2d9ee10c6f15
    contract_hash: dbc517707f67dccc536283b39156cb59d476d0fa5c8ba42d30bb7dccd3f421a9
    binding_hash: 928b590b35c53109968a386df8aedb3133adfc6efdb139b4498a1e1230236b20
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