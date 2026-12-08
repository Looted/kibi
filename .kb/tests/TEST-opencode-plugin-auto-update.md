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
    receipt_id: PR-226cd3d7c9fbbd9a5cc79d26
    test_id: TEST-opencode-plugin-auto-update
    scope: end_to_end
    outcome: passed
    code_snapshot: 6e601b4fd7714b24a8261fc4e15f4d08cd9e8bc931df6b774273fd5e93a74e89
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T12:07:15.266Z'
    finished_at: '2026-12-08T12:07:15.468Z'
    artifact_digest: f3cf1cd2ff465999886cb090dbe3ebb40c56b05ed8035f49aec46569492d8a59
    contract_hash: ac8f921c63d025bd77322efdc16a605f70e3a143ccc399667a588275b1d49bf3
    binding_hash: abac3247a8f6b465a3e15da903dcdcea2eb9d85c135caa386f04a19987a97b46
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