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
    receipt_id: PR-c8a879276ae36a053e4867e8
    test_id: TEST-kibi-no-git-adoption
    scope: end_to_end
    outcome: passed
    code_snapshot: 6e601b4fd7714b24a8261fc4e15f4d08cd9e8bc931df6b774273fd5e93a74e89
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T12:06:29.019Z'
    finished_at: '2026-12-08T12:06:45.027Z'
    artifact_digest: 10da83deb15cb64bab5f474144be271e664832aec327a863f48a5584a12fee4e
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
