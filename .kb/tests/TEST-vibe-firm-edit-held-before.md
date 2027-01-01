---
title: The Vibe pre_tool hook holds an edit of firm code once before it lands
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - vibe
  - hooks
  - firmness
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-vibe-firm-edit-held-before
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-03T16:27:27.802Z'
id: TEST-vibe-firm-edit-held-before
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-63aed7433b54e36fa408d37d
    test_id: TEST-vibe-firm-edit-held-before
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 2f153cdbec10a8e8e16efbc9d7872c5d580e60abc8939ba0dbc97e3fc82649ba
    binding_hash: caec640b914ceb654e65d0cd072b2c7402ec15bba429054110399b9f4244df27
    fingerprint: 9b47f175eed9e431f437f26b43e65856cf14a35df4fdf26b0ae5efc9feb2f105
    fingerprint_components:
      contract: 2f153cdbec10a8e8e16efbc9d7872c5d580e60abc8939ba0dbc97e3fc82649ba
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
      - symbol_id: SYM-test-vibe-firm-edit-held-before
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-vibe-firm-edit-held-before: the kibi-vibe guard denies an edit of a firm requirement's code with the requirement, its statement and the review input, holds the retry again while no keeps receipt covers it, and passes reads, .kb files and KIBI_CONFIRM_FIRM_EDITS=0. Added after the Dec 3 2026 benchmark run with Mistral Vibe, in which Kibi told Vibe agents about a firm requirement only after they had edited its code.