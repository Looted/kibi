---
title: kb_search gives a result row's text once, a governing title once, and every operation result lists each next action once
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - cost
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-search-result-text-once
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-13T19:38:27.117Z'
id: TEST-kb-search-result-text-once
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4bd1c58c48fa9a0f9f980106
    test_id: TEST-kb-search-result-text-once
    scope: end_to_end
    outcome: passed
    code_snapshot: 20c5f412998e063a0a5c6ad074ce886bd624e1d39aa91e3d96cbfa871d675efd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:19:11.283Z'
    finished_at: '2027-01-01T14:05:52.847Z'
    artifact_digest: e73ea1c6bd8bf8b43c91fff3f75dbb013f599a15435ac60a90480730e2602b1d
    contract_hash: 30b087d38aa5361236c5d0a7d6a715bacb88d0272a0e5918bafcb7f7929f0c03
    binding_hash: 30c3a376553905e5ac04ce3f8973ff244eb0200c4dea2ac5c4a5b269ef538b6c
    fingerprint: 44a199ea1c314222203327c7e45799bec5718333bc9babf8f6a7054e1425b8f7
    fingerprint_components:
      contract: 30b087d38aa5361236c5d0a7d6a715bacb88d0272a0e5918bafcb7f7929f0c03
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
      - symbol_id: SYM-test-kb-search-result-text-once
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-search-result-text-once: a kb_search card row whose line spells out its title, status or firmness leaves those out of its entity summary, a governing requirement whose statement opens with its title omits the title, the CLI table renders the title from the line, and the result envelope, kb_search and kb_record/kb_upsert list each next action once. A false pass would be a row that keeps both its line and the same summary field, a title shown twice, or a repeated next action.
