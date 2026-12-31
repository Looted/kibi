---
title: 'End-to-end: the stop reminder about unchecked edits'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/stop-reminder.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-stop-reminder-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:31.215Z'
id: TEST-shared-stop-reminder-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-652dd6436f61e49544b87dcc
    test_id: TEST-shared-stop-reminder-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 4b14ec9098f7ee345c693d525016ffea86677d9635a53e2fbf207bbd7457c187
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T15:21:14.496Z'
    finished_at: '2026-12-31T15:21:15.202Z'
    artifact_digest: e8a2ef2d98810f23e97b5fa775c6d508862285a563d8dfa3befc71574828e246
    contract_hash: 2096fc8ecad6a8ac3f7d8e7b50e9302adc16b9e43e4084dc9a10a880ba73c518
    binding_hash: 3a1a0385d10ab63c09f0e5a24add687556c96b2f626ca86965dc6942c276c044
    fingerprint: a8be2db6c98dee6320eeba08f771544d7ec1c56e370dfb712e8f69b6bb5e6639
    fingerprint_components:
      contract: 2096fc8ecad6a8ac3f7d8e7b50e9302adc16b9e43e4084dc9a10a880ba73c518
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
      - symbol_id: SYM-test-shared-stop-reminder-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A fresh engine per event over a real workspace, as hook processes run: tool and in-place shell edits, checks that cover, fail, only probe rules or come first, and two stops at once.