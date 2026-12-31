---
title: The staged check blocks a change at a macro place and no other
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-staged-macros-tests
      target: default
  success_policy: all_required_first_attempt
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T12:23:17.755Z'
id: TEST-cfamily-staged-macros
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f0b38a39e443cd7918b7f00a
    test_id: TEST-cfamily-staged-macros
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 2c130cad3127a75354b86aede4cd1dbffc4108b28918d4ad68099c0bd249c827
    binding_hash: b41101d691eb4b4aa7c5df0101483abf6f4d037b66adcac1edd5b6d9fd07c5a7
    fingerprint: 49647c53cbec265c96b3fcd1c8818138374af91263799b7ae898a205317045a9
    fingerprint_components:
      contract: 2c130cad3127a75354b86aede4cd1dbffc4108b28918d4ad68099c0bd249c827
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
      - symbol_id: SYM-cfamily-staged-macros-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Runs `kibi check --staged` in a repository that selects the tree-sitter plugin, on a C++ file with macros Kibi cannot read: edits elsewhere and moves pass without an impact policy, edits, removals and new macros at a place are refused, an authored impact review lets one through, and the review asks about a moved part.