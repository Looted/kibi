---
title: kibi migrate refreshes outdated kibi-managed hook sections on both routes and skips hook managers
status: active
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-11-25T09:44:08.089Z'
id: TEST-cli-migrate-managed-hooks-refresh
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cli-migrate-managed-hooks-refresh-verifier
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-304f51d902353417ee05cec8
    test_id: TEST-cli-migrate-managed-hooks-refresh
    scope: end_to_end
    outcome: passed
    code_snapshot: b99e9ff78d78a9bbda7d63d047bf70e72e185ce494ab47c14b6cf92edf8ff053
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T10:24:32.107Z'
    finished_at: '2026-12-26T10:24:36.227Z'
    artifact_digest: 79a5aaac510d6ff02034b3a8b327bcb5e03802cf5851975662c1663ac4af7b7c
    contract_hash: 35a3d9b1cf5a3fc90f53e549b68be8d7a0b68f3d42904cba22a48f5d18f7135f
    binding_hash: d8c6cc5f5d43e18f02723df923e4d4f31a1d7a79df27ece75c8147bb4fa1c056
    fingerprint: 38c2eab98b5308f9f9b2f50ea5d3871bc590c31e22da50e4c9bfc2ee231c7dcb
    fingerprint_components:
      contract: 35a3d9b1cf5a3fc90f53e549b68be8d7a0b68f3d42904cba22a48f5d18f7135f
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
      - symbol_id: SYM-cli-migrate-managed-hooks-refresh-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `kibi migrate --yes`, `--dry-run`, `--format json` and `--apply-safe` in real Git repositories whose kibi-managed hook sections were written by another template, checks that the sections are rewritten while user lines stay, that the plan carries the automatic `git-hooks-refresh` action with its template digest and that a plan for another digest is refused, and that hook-manager checkouts, symlinked hooks and hooks without a managed section are left alone (packages/cli/tests/commands/migrate-managed-hooks.test.ts).
