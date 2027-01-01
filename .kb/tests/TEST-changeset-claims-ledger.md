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
    receipt_id: PR-29f0ea165c3705f87dd758c3
    test_id: TEST-changeset-claims-ledger
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 5ee72f213baa5267a9ce4aa1733be013cbaa6a28138ea8ee4a40d7561d58496b
    binding_hash: 03e51bc7d8df362ef37b63c83f132357948da0b3658222622e482a1d591fb4d8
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
