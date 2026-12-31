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
    receipt_id: PR-a3e158672c485bbc7a78dfdc
    test_id: TEST-pi-extension-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: f265d96c713e2c31842f9db0c4d1412d6ff69063a506e3d5d3ddeefc50b87902
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T17:25:58.514Z'
    finished_at: '2026-12-31T18:45:04.452Z'
    artifact_digest: 9126fca4cedbe5e79b33af96fa39264e28a3bf8b1c68ab1f969f8434a3f4ad04
    contract_hash: f947111d54e6c70bceb8e9c6953fc75e6c0683a076cb6873930c15674013309d
    binding_hash: 075600a3e22efb2a060da2eedb10ac70a5546d745756d2914abd6438f23102c6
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