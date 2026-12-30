---
title: "Packed e2e: the committed portable hooks answer a client's events"
status: pending
tags:
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-agent-plugin-hooks
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:31:08.610Z'
id: TEST-agent-plugin-portable-hooks
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3d417ff6fd3ae8c3406653c1
    test_id: TEST-agent-plugin-portable-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 1200aafaf3a6b8a4016a6ae693d375bba304443d7554acf6cef1a260563729a4
    binding_hash: 6d68d377fd97b9ffec892e08ada57b10efc91bdb0d2170124b263c59b5183b82
    fingerprint: 44f1ad94104c332766e9f922aae4469fc540bb125d7078224a4301715d7566c8
    fingerprint_components:
      contract: 1200aafaf3a6b8a4016a6ae693d375bba304443d7554acf6cef1a260563729a4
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
      - symbol_id: SYM-e2e-agent-plugin-hooks
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Copies the committed artifact without node_modules, runs the handlers hooks.json names as an Agent Plugins 1.1.0 client does, and reads their output. It also checks that PreToolUse answers only a pull request made while an assumption is open, with a denial.