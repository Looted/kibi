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
    receipt_id: PR-04a8f7ab26d7b7f99a3af560
    test_id: TEST-dsh-plugin
    scope: end_to_end
    outcome: passed
    code_snapshot: 04e8dd8348d725cd5f38ab63137378192a417b6cf97ff7c204416e0f09513c07
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T08:19:54.496Z'
    finished_at: '2026-12-28T08:39:22.399Z'
    artifact_digest: 76cfff9b53e7e4c2b6e0a0315dc50e299263668ca12171f70bfb86ca923eec85
    contract_hash: 67095bd40c6c2513a8ebe8f9ff8d7d8bdd056612de1a0e5deabaaa92782e1347
    binding_hash: e23beec9b1a30778d5577915016bf534650e190f7727a4def74e823d32a18dc1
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