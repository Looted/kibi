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
    receipt_id: PR-d1f4926163edb443620df228
    test_id: TEST-changeset-claims-ledger
    scope: end_to_end
    outcome: passed
    code_snapshot: 753fc495aa017041234da5394cee7987c50d5a3dd4738e2525c44f0004d4804a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:01:38.283Z'
    finished_at: '2026-12-18T16:01:38.964Z'
    artifact_digest: 162a281cb5796fbee4852be1534d0f6bc19e7049f5141863165f088071201fca
    contract_hash: 5ee72f213baa5267a9ce4aa1733be013cbaa6a28138ea8ee4a40d7561d58496b
    binding_hash: 4e03faa711a092b81d2114ca14600da68c62c005921f30144ec4c30da6d9a0cf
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
