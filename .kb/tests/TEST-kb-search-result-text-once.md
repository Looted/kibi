---
title: kb_search gives a result row's text once, a governing title once, and every operation result lists each next action once
status: pending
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
    receipt_id: PR-e2919ce46d3f6a089174dbff
    test_id: TEST-kb-search-result-text-once
    scope: end_to_end
    outcome: passed
    code_snapshot: b63ee89e1c30f690c2c4972108f150b5a4c13b22194400c4aa0ff4f999e1a531
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T23:07:10.242Z'
    finished_at: '2026-12-18T23:07:10.971Z'
    artifact_digest: 010df494022cca422b7f74f880a40ab243639ef19fb7dca130f3a9f8a9e4d649
    contract_hash: 30b087d38aa5361236c5d0a7d6a715bacb88d0272a0e5918bafcb7f7929f0c03
    binding_hash: 8a2438cb1c3c6b93a2590f64966c703573ed779cca4e3273eeb90d7b34ec2a1a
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
