---
title: dsh plugin on a booted Cordis kernel
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:38:38.854Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-dsh-plugin
      target: default
    - symbol_id: SYM-test-dsh-session
      target: default
  success_policy: all_required_first_attempt
id: TEST-dsh-plugin
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-66317de9dde50aeda047da6b
    test_id: TEST-dsh-plugin
    scope: end_to_end
    outcome: passed
    code_snapshot: 127df665f575f5894dfd3fc0dbe64f3205e742568262faa435ffd982e70673b6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T14:56:53.035Z'
    finished_at: '2026-12-31T16:28:07.036Z'
    artifact_digest: 89105ecd21b7670a634219eda12902e087d0d0539739ba817df1b4118e9c03ee
    contract_hash: 67095bd40c6c2513a8ebe8f9ff8d7d8bdd056612de1a0e5deabaaa92782e1347
    binding_hash: c2ad56c141cc7cffa6cc5a459b41399125f355b210f265d0520aae78715d145e
    fingerprint: f548f72c3dcec4a76e2cdf658f43ce1ccda24cd341c41bfdecc454ac07b3ddaa
    fingerprint_components:
      contract: 67095bd40c6c2513a8ebe8f9ff8d7d8bdd056612de1a0e5deabaaa92782e1347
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
      - symbol_id: SYM-test-dsh-plugin
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-dsh-session
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Boots a real Cordis context with the plugin and drives the dsh events against a stand-in agent, and drives the session logic against a fixture knowledge base. The agent scope is a stand-in, so it does not prove that a particular dsh release mounts the MCP client or the skill provider. It also checks that only a call opening a pull request while an assumption is open is denied.