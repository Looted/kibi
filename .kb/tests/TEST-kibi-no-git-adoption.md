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
    receipt_id: PR-205af487f078ee33e9891caf
    test_id: TEST-kibi-no-git-adoption
    scope: end_to_end
    outcome: passed
    code_snapshot: 935f428ed5dfa5e69972aeebee4746a3a121e7be595e00c35a81348ca2cfed60
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T04:46:33.182Z'
    finished_at: '2026-12-26T04:55:33.145Z'
    artifact_digest: 32ccf1bc0dea95666fe480b77f1462e4b396f3fc97c4c0ad1507e0b50de11145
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
