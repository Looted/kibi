---
title: Verify the Pi extension's hooks and MCP registration
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?".
  recorded_at: '2026-12-25T02:32:51.429Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-pi-hooks-test-suite
      target: default
  success_policy: all_required_first_attempt
id: TEST-pi-extension-hooks
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-32b5c01b11fa04b2b32f43b1
    test_id: TEST-pi-extension-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: f947111d54e6c70bceb8e9c6953fc75e6c0683a076cb6873930c15674013309d
    binding_hash: 0a9c86bf8eed99663cc17d27f4246959c0dff9c5ec576a0d24a0606d77860dbe
    fingerprint: d6b68373107323956b6e7b87796242c7f4b3147bed2418a2f4ca2fda7b59ee10
    fingerprint_components:
      contract: f947111d54e6c70bceb8e9c6953fc75e6c0683a076cb6873930c15674013309d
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
      - symbol_id: SYM-pi-hooks-test-suite
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`bun test ./packages/pi/tests/hooks.test.ts` drives the extension's event handlers with a stand-in for Pi in a temporary Kibi workspace: the session brief, rule notes, linked requirements, edit warnings without blocking, the end-of-turn reminder, silence outside Kibi, failures and the MCP registration in trusted and untrusted projects. It also checks that only a call opening a pull request while an assumption is open is blocked.