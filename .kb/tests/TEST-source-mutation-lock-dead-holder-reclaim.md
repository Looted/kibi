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
    receipt_id: PR-da39c9221662ba76238d7983
    test_id: TEST-source-mutation-lock-dead-holder-reclaim
    scope: end_to_end
    outcome: passed
    code_snapshot: 143dcc6f127c4225d0a4f7234e8c2d0612617adf7034a14e0af76a5a63ac62ef
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T11:26:20.223Z'
    finished_at: '2026-12-21T11:26:20.355Z'
    artifact_digest: 4e7fdfc1f4a13c8be74611a874a4e60f53f0ed102404bdaea4e4a61b5ce445b6
    contract_hash: 34308b64237d63303593c2f198a73f430c033b187d02cdcec8758d00764ae634
    binding_hash: 021f97f678ca0607af966cec7213fe1a11b448b806ebe67b5c2ba43a51614d09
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