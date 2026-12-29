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
    receipt_id: PR-68c6ea96a1ac64cad8b95e3c
    test_id: TEST-source-mutation-lock-dead-holder-reclaim
    scope: end_to_end
    outcome: passed
    code_snapshot: 93183179fe3c77bd0179777416343c2912f58772effb66d4de9284fe84cebd46
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T12:02:38.800Z'
    finished_at: '2026-12-29T12:02:39.380Z'
    artifact_digest: 273a6d4cf827e420967a4cd23595542a1269c630d896825235a1aeb9b43b3e8f
    contract_hash: 34308b64237d63303593c2f198a73f430c033b187d02cdcec8758d00764ae634
    binding_hash: 8aec1c5a4a15adaeb4072fd2e066962a7fe38658afcdd10ca0ea2e499f1dfbd2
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