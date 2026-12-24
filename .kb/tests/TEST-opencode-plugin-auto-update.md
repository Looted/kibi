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
    receipt_id: PR-85b35afd4dc2ad7f0277506b
    test_id: TEST-opencode-plugin-auto-update
    scope: end_to_end
    outcome: passed
    code_snapshot: d3e96c6db7f0eb466ce15f146151bcad2b9cf02c359dfdeb6836f1129cae4254
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T03:38:06.361Z'
    finished_at: '2026-12-24T03:38:06.562Z'
    artifact_digest: 660f1844b8f578a1e0a42cd74bd329a98456920c48a3f8c64ef6e667006bfa21
    contract_hash: ac8f921c63d025bd77322efdc16a605f70e3a143ccc399667a588275b1d49bf3
    binding_hash: b5dc5492c269cad2eb1d4a44614d56b66f6070db916cceb9e0bfa03d92fa70b4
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