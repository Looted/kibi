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
    receipt_id: PR-870a500097d09d2afd610f0e
    test_id: TEST-firm-edit-holds-needs-answer
    scope: end_to_end
    outcome: passed
    code_snapshot: 6fbc8021f6e5a5eed8995df9eb9c5313e7fe8483f02425e946c35c23fa6b802e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-10T03:06:17.522Z'
    finished_at: '2026-12-10T03:06:19.919Z'
    artifact_digest: 60ccba1614c552119eb3cee556f3c34e5592e9cf63c6d2dcc0fb04e7857d36a1
    contract_hash: ea20a22476e713b23ccaf8762b5e0940dedbafe4a93ef967368270f486595303
    binding_hash: 4ccf9d8b1b7d46163132fa36ff9eba1fd750f5f4fde30b20ca94f1515af4bb94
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