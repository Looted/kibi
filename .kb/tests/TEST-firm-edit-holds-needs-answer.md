---
title: A holds verdict after a conflict needs the person's reply to a question naming the commit
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - check
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-holds-needs-answer
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T22:06:54.094Z'
id: TEST-firm-edit-holds-needs-answer
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6bd1e016ca7108b0a3f217df
    test_id: TEST-firm-edit-holds-needs-answer
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: ea20a22476e713b23ccaf8762b5e0940dedbafe4a93ef967368270f486595303
    binding_hash: 40277868047cbd510edc44841a279f73a6278f55d01982ab237ccc6195115553
    fingerprint: ff5c4228a9ea2ef4fc15a91fb6ec5d09a9f72bed7cc02ce6bc7d7c08a145c4ca
    fingerprint_components:
      contract: ea20a22476e713b23ccaf8762b5e0940dedbafe4a93ef967368270f486595303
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
      - symbol_id: SYM-test-firm-edit-holds-needs-answer
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-holds-needs-answer-after-conflict. It builds temporary Git repositories where a file was committed before the requirement was recorded, and asserts that kb_review_firm_edit refuses holds without a question naming the commit or with a reply that is the question or part of it, accepts a distinct reply and stores the question, and leaves holds unchanged where a later commit changed the file or Git has no history. It would pass falsely if the fixture file were committed after the requirement.