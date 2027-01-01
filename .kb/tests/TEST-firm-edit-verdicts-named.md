---
title: Firm-edit verdicts are named before the review and a refusal carries the review to send
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-31T10:21:25.040Z'
id: TEST-firm-edit-verdicts-named
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-verdicts-named
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0060f1e84b90f1106bf5153b
    test_id: TEST-firm-edit-verdicts-named
    scope: end_to_end
    outcome: passed
    code_snapshot: 083e27288fe4ce6b0f45acb7f579ff6690fa44fb4ab14cf362b3ceb8d56e1515
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T13:03:01.091Z'
    finished_at: '2026-12-31T13:04:18.329Z'
    artifact_digest: a510d66b3631d2f2b5b9307a879faa465d2e376e8ab93f939a23d803c0e54558
    contract_hash: e65a4515b953eb69dbb29257b411521e1064b111816d577ae2bad3813fca8938
    binding_hash: d26811b3888b01d528457e94e14f94c5e83cc56dff71e891789c0504f026643c
    fingerprint: 0f05f79066289f7d3489a11cb65d3710081bfaba8011d15107da401bd68d3191
    fingerprint_components:
      contract: e65a4515b953eb69dbb29257b411521e1064b111816d577ae2bad3813fca8938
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
      - symbol_id: SYM-test-firm-edit-verdicts-named
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Through the installed commands, kb_check names the verdicts accepted for code older and newer than its rule, and each refused review (an unfounded assumption, keeps on older code, a missing conflictQuestion, an early holds) is answered by sending the returned input with its placeholders filled (packages/cli/tests/consumer/firm-edit-verdicts.test.ts). The same is checked in one process, with the branches the commands do not reach (packages/cli/tests/operations/firm-edit-verdicts-inprocess.test.ts).

A false pass would be a retry that is accepted only because the test rewrote more than the placeholders.
