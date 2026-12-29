---
title: Source mutation lock dead-PID reclaim and janitor cleanup tests
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-21T08:29:06.118Z'
id: TEST-source-mutation-lock-dead-holder-reclaim
type: test
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-workspace-mutation-lock-reclaim
      target: default
    - symbol_id: SYM-test-cli-engine-janitor-workspace-sockets
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d35c005f85eadfc5f00559c8
    test_id: TEST-source-mutation-lock-dead-holder-reclaim
    scope: end_to_end
    outcome: passed
    code_snapshot: 9ebe89ea529c9fedf7c0e3b8ab264afae31ea412f03348d8b83f2e7a380dfe08
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T11:43:00.354Z'
    finished_at: '2026-12-29T11:43:01.091Z'
    artifact_digest: 5cfb1c5a482ecc403c703819aa1618c61f95ec44d999ff4b17bc8a786f3e518f
    contract_hash: 34308b64237d63303593c2f198a73f430c033b187d02cdcec8758d00764ae634
    binding_hash: b0d1aea9650fe9412ef3152a9133e113c54162fab11987492e4878aaffb04c87
    fingerprint: 22cf6d6b1475307216ddc7b8de8f02e45f1dc511f01bf3d74741bdfdd894ef49
    fingerprint_components:
      contract: 34308b64237d63303593c2f198a73f430c033b187d02cdcec8758d00764ae634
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
      - symbol_id: SYM-test-workspace-mutation-lock-reclaim
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-cli-engine-janitor-workspace-sockets
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Verifies reclaimDeadSourceLockPolicy, findUnfinishedRecoveryJournals, markWorkspaceMutationLockRecoveryRequired, and sweepSourceMutationLock in packages/cli/tests/operations/workspace-mutation-lock.test.ts and packages/cli/tests/prolog/janitor.test.ts. Requested by the maintainer on 2026-12-21.