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
    receipt_id: PR-5cb8acbf93270b87e9c064a4
    test_id: TEST-kb-search-result-text-once
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: 30b087d38aa5361236c5d0a7d6a715bacb88d0272a0e5918bafcb7f7929f0c03
    binding_hash: e25212053153e2a85e32a74e13c7c0b6dc6ccab067f0190c9eef46a1e1eca2af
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
