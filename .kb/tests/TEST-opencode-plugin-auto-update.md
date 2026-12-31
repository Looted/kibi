---
title: OpenCode plugin auto-update tests
status: active
priority: should
tags:
  - opencode
  - auto-update
  - npm-scope
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-opencode-plugin-auto-update
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:16.224Z'
id: TEST-opencode-plugin-auto-update
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e2d1487cfae30ff8d7f00122
    test_id: TEST-opencode-plugin-auto-update
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: ac8f921c63d025bd77322efdc16a605f70e3a143ccc399667a588275b1d49bf3
    binding_hash: 3f054dac7c7ee4337c37e2cd5ebbcf89d65db7c9abb30064f4acde1c57b25cfb
    fingerprint: 4ed092cd9a481f04426138837de755171d53436d088970d19eb085cc774f2024
    fingerprint_components:
      contract: ac8f921c63d025bd77322efdc16a605f70e3a143ccc399667a588275b1d49bf3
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
      - symbol_id: SYM-test-opencode-plugin-auto-update
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the OpenCode plugin's auto-update suites: finding the plugin entry under @getkibi/opencode or kibi-opencode in project and global configuration, the dist-tag lookup per channel, refreshing OpenCode's cached install, the notice for an exact pin, and the move notice for a kibi-opencode entry, which a file:// entry does not get.