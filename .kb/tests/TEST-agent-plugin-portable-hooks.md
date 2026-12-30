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
    receipt_id: PR-caf84663a06e41605e291265
    test_id: TEST-agent-plugin-portable-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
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