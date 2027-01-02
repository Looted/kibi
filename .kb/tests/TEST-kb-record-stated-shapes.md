---
title: kb_record reads near-miss shapes, refuses a file-only code entry, and returns a duplicate statement with what it does not record
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
  - agent-writes
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-record-stated-shapes
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:30.756Z'
id: TEST-kb-record-stated-shapes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2a329bbe14d334eb975c9495
    test_id: TEST-kb-record-stated-shapes
    scope: end_to_end
    outcome: passed
    code_snapshot: 48a9104cbe9b9c0a1ce3e5e0ef9554fe7b3faa37a9b7bf36829acc2ed992d306
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:49:10.213Z'
    finished_at: '2027-01-02T01:52:51.923Z'
    artifact_digest: 1d880ca92dd0e03340b260ad442460c54071287ffa45bf30c7f16a650c5e27a5
    contract_hash: 38c3017551aca24cfde82be43c05dea99b82819261862e65c706f474b0338276
    binding_hash: 803470a55e189b9ce42168cfe13597db82c3704b6e60171de6e0d14f2b5fe04f
    fingerprint: fd838ef2685b54b263c1f3e4ec268444a1a2ea8e9cd0be3270c2225210b0545f
    fingerprint_components:
      contract: 38c3017551aca24cfde82be43c05dea99b82819261862e65c706f474b0338276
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
      - symbol_id: SYM-test-kb-record-stated-shapes
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-record-accepts-stated-shapes, REQ-kb-record-code-needs-symbol, REQ-kb-record-duplicate-statement and REQ-kb-record-duplicate-lists-differences: executeRecord, with fakes for kb_upsert and kb_check and against a real store in the equivalence suite, reads "file#symbol" strings, one unwrapped entry, origin.ref and rationale into the canonical input and shows it, refuses a path, a path with a line suffix or a {file} entry with the file's declarations in the message and a retry placeholder even when the file has one declaration, returns the current requirement for a repeated statement without calling kb_upsert, and lists a human saidBy or quote, another reason, an assumption, unlinked code and a test as not recorded with a kb_upsert next action or a question for the person. A false pass would be a file-only entry linked to the file's only declaration, a duplicate that wrote something, or a duplicate result that hides what the call carried beyond the statement.
