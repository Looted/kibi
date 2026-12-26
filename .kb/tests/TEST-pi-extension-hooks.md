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
    receipt_id: PR-b5b7df15d3a257f60803846e
    test_id: TEST-pi-extension-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 1b4c4188b5696a848bcd80f35f4bad0f7d30d2fff6ba6fc6500fec7080ed4c01
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T05:11:25.338Z'
    finished_at: '2026-12-26T05:11:25.767Z'
    artifact_digest: 821d2b94b1f6fc8e8bbc081d6e5994fa4dcdc9151f21cec19251b457444f43f3
    contract_hash: f947111d54e6c70bceb8e9c6953fc75e6c0683a076cb6873930c15674013309d
    binding_hash: a9c61a391503c683173564d9f389d97e846d26fbb38ccaf49884f077fa38c922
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