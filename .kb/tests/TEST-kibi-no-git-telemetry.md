---
title: No-Git telemetry tests
status: active
priority: must
tags:
  - vcs
  - branching
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  ref: 'Maintainer, 2026-11-25: "So I think we should print some kind of warning, an advisory to use Git. but we shouldn''t completely block Kibi usage."'
  recorded_at: '2026-11-25T09:22:06.370Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-cli-failure-categories
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-no-git-telemetry
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5f18a624aeaac4a4d808ae70
    test_id: TEST-kibi-no-git-telemetry
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: a0bcbba07404c61fc6dbb425c60fcf722c958f02c0bdb770a65fd9ca27e75457
    binding_hash: 5fb5d97b7379af64ba1754858713922b112bd5243bd1f399f20bce4f0ed71d15
    fingerprint: c59366e8e844b54f630080a3f9ace73fcc8ff5016eea4c57c34d468c9718d93b
    fingerprint_components:
      contract: a0bcbba07404c61fc6dbb425c60fcf722c958f02c0bdb770a65fd9ca27e75457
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
      - symbol_id: SYM-test-kibi-cli-failure-categories
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks the CLI events of a successful init, the refused commit gate and an unreadable repository outside Git, with their status, category and vcs (packages/cli/tests/cli-failure-categories.test.ts), the vcs and vcs_reason properties and the rejected categories in agent-core (packages/agent-core/tests/usage-telemetry.test.ts, packages/agent-core/tests/usage-telemetry-outcomes.test.ts), and the events the built CLI queues for kibi init, kibi status and a refused kibi check --staged in a directory outside Git (packages/cli/tests/consumer/outside-git.test.ts).
