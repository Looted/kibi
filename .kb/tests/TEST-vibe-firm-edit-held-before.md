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
    receipt_id: PR-4e9fc7bb2ada7bef0a9211d6
    test_id: TEST-vibe-firm-edit-held-before
    scope: end_to_end
    outcome: passed
    code_snapshot: 40839de0ad2a3b178e12ac65d28e765f39f1a0a58928c2f8113e83af9ed04603
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T00:52:11.061Z'
    finished_at: '2026-12-22T00:52:12.813Z'
    artifact_digest: 4d83e0c054a6876886785878fc2120093852ae786374082e232aeb2d2c026689
    contract_hash: 2f153cdbec10a8e8e16efbc9d7872c5d580e60abc8939ba0dbc97e3fc82649ba
    binding_hash: 65b56229e0a8240fcda85a9ed6725d656c4f68a6b21126e92e49a3d8780bba30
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