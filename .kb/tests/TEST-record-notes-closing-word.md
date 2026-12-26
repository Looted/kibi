---
title: A statement that closes a list the person left open gets a note and the write succeeds
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-11T07:32:00.000Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-closing-words
      target: default
    - symbol_id: SYM-test-record-closing-word-e2e
      target: default
  success_policy: all_required_first_attempt
id: TEST-record-notes-closing-word
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-516ca0e8158ad73c1c2e4895
    test_id: TEST-record-notes-closing-word
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T08:56:29.712Z'
    finished_at: '2026-12-26T08:57:23.608Z'
    artifact_digest: 8f8d5b49365f98eb7c43ed59d1ca26faf0ad76a9b1db02361847f833ec6646f8
    contract_hash: 41301a29bed6e0776db69ce43ee5c185164a39276d0cf627b47c2e30a09d601e
    binding_hash: 78684de9c97801cef876a4be8f75d98ac8368bcba313d3bd0a52efe4e97c6254
    fingerprint: 2d54d5499e10925fd5e0be660c4b4578c386f1bcc5e3c8ede6b5b97ebdea940c
    fingerprint_components:
      contract: 41301a29bed6e0776db69ce43ee5c185164a39276d0cf627b47c2e30a09d601e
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
      - symbol_id: SYM-test-closing-words
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-record-closing-word-e2e
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-record-notes-closing-word-not-said: closingWordNote adds a note only when a requirement statement has a closing word (only, solely, exclusively, nothing but, nothing else, no other) that the cited human words lack and the statement changed (packages/cli/tests/operations-mutation/mutation/closing-words.test.ts), and kb_upsert returns it in warnings and nextActions while the write succeeds and is stored (the e2e case in packages/cli/tests/consumer/upsert-assumptions.test.ts).