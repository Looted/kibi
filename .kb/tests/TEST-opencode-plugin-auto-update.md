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
    receipt_id: PR-d27cbbbe38301bab0d9ebca6
    test_id: TEST-opencode-plugin-auto-update
    scope: end_to_end
    outcome: passed
    code_snapshot: dcd7ea1bf380f9aaf2a6b66eb142b73e16ad551d3a423b7ef62c06f7fc1e183e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T04:52:42.973Z'
    finished_at: '2026-12-14T04:54:36.985Z'
    artifact_digest: 537053258d4c828bcc9150a362184174c87592347e4c472ba97e4536ef359ed4
    contract_hash: ac8f921c63d025bd77322efdc16a605f70e3a143ccc399667a588275b1d49bf3
    binding_hash: cb6afc53faf2d29b23f73bdf9fdf9968b0e126605a3f654482eb963600c474df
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