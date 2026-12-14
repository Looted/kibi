---
title: No-Git store adoption tests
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
  recorded_at: '2026-11-25T09:21:30.076Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-no-git-adoption
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-no-git-adoption
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-746b7d017802781e33af11a6
    test_id: TEST-kibi-no-git-adoption
    scope: end_to_end
    outcome: passed
    code_snapshot: dcd7ea1bf380f9aaf2a6b66eb142b73e16ad551d3a423b7ef62c06f7fc1e183e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T04:52:42.973Z'
    finished_at: '2026-12-14T04:54:36.985Z'
    artifact_digest: 537053258d4c828bcc9150a362184174c87592347e4c472ba97e4536ef359ed4
    contract_hash: b565fa9015bf08c99a67b2ff8a2c9be29e0ad3b828e41eb827d8866bc738e723
    binding_hash: 74843a0a7813ff4b181b869653cd81713aca5a38bfe9a10a288e7a6a642a18cc
    fingerprint: cf6317c4a0dd0b3f230364b9c2200e9add0c738e22ce1707ef43032b791d33f9
    fingerprint_components:
      contract: b565fa9015bf08c99a67b2ff8a2c9be29e0ad3b828e41eb827d8866bc738e723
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
      - symbol_id: SYM-test-kibi-no-git-adoption
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that adoption seals only untracked syncable sources for the new branch, moves the store into recovery with a committed journal, happens once, is reported once, does nothing without a no-Git store or for a named store, and handles a lost race (packages/cli/tests/vcs/no-git-adoption.test.ts); the protocol envelope reporting it (packages/cli/tests/cli-protocol-mutation.test.ts); and the built CLI carrying both requirements over after git init (packages/cli/tests/consumer/outside-git.test.ts).
