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
    receipt_id: PR-dc423c674e39360ae916eac9
    test_id: TEST-pi-extension-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: f947111d54e6c70bceb8e9c6953fc75e6c0683a076cb6873930c15674013309d
    binding_hash: 4805d150199f28258c26ca5bdba73ec01c368836edcf6efe1d4abb6f1ef82b1d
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