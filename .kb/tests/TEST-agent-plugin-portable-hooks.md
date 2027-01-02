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
    receipt_id: PR-517aaa1d171804369d1cff23
    test_id: TEST-agent-plugin-portable-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:29:58.029Z'
    finished_at: '2027-01-01T11:35:03.439Z'
    artifact_digest: aa174197b78dca986c0d4d4c6371706304d896a3f2a1cfc1488ff7f6148f7fed
    contract_hash: 1200aafaf3a6b8a4016a6ae693d375bba304443d7554acf6cef1a260563729a4
    binding_hash: fdb5d8ddf8468a033352a3a5a9fec534790f90751ee886e8f64bb07a4b2515e0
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