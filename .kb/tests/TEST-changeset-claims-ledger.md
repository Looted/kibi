---
title: 'Changeset claims ledger: claim forms, test links, contradictions and the three gates'
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - release
  - changesets
  - claims
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-changeset-claims-ledger
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T14:38:39.104Z'
id: TEST-changeset-claims-ledger
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ead6ff5cbe1009d8985c72f5
    test_id: TEST-changeset-claims-ledger
    scope: end_to_end
    outcome: passed
    code_snapshot: 02a601fd88219a1facaf48ef2340b38f3bf4ac882074b9aef561eefb3ee7b480
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T08:00:58.249Z'
    finished_at: '2026-12-21T08:04:39.533Z'
    artifact_digest: 1d8c5a4953237dac78a9d104e20360cc6bae6abee1f670206a032d51f4cf8424
    contract_hash: 5ee72f213baa5267a9ce4aa1733be013cbaa6a28138ea8ee4a40d7561d58496b
    binding_hash: 2250a4d459d667af1fbcd97959c03cedb1666cc1059915ab7655b4f4ed3646e5
    fingerprint: 130a158a50b97596abcfc4c1b1595256b2c45994b16acb405ad132524dda5691
    fingerprint_components:
      contract: 5ee72f213baa5267a9ce4aa1733be013cbaa6a28138ea8ee4a40d7561d58496b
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
      - symbol_id: SYM-test-changeset-claims-ledger
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the unit tests of the claims ledger: the four claim forms and their patterns, the test link and what it must show (the test exists, asserts, reaches the CLI, MCP or a hook, names the CODE, loops over the registry), the contradiction check, the pre-commit entry reading the Git index, and `release:check` failing on an unlinked claim. The pending changesets themselves are checked by the same code in the commit gate, `release:check` and CI.
