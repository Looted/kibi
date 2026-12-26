---
title: kb_author_impact_review writes, refuses and carries impact-review decisions
status: passing
priority: must
tags:
  - impact-policy
  - public-preparation
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-19T21:00:00.000Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-impact-review-authoring
      target: default
  success_policy: all_required_first_attempt
id: TEST-impact-review-authoring
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9cf25870a55dd4fa62a223cc
    test_id: TEST-impact-review-authoring
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: 7195e68aa4e6c549b45dcd5595cff5da30d0bf35eeed2b9c95e52e8394e5338b
    binding_hash: 11dfb0ccafb568fe8590392901ede3c95426b4a2d68ff93030346140b86a3dbc
    fingerprint: 8350ec88db957fe581fe84b56cfebd29acd753bcd8f3e1c6de5dfa16e4566a82
    fingerprint_components:
      contract: 7195e68aa4e6c549b45dcd5595cff5da30d0bf35eeed2b9c95e52e8394e5338b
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
      - symbol_id: SYM-test-impact-review-authoring
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kb_author_impact_review on real staged Git repositories (packages/cli/tests/traceability/impact-review-authoring.test.ts): a record written from decisions and the captured evidence that the strict parser accepts, unstaged, with the reviewer id and review time; a refusal for a scope fingerprint other than the captured one that writes nothing; refusals for a decision naming an unknown requirement, a decision without its rationale, an unknown path and a path decided twice that leave the existing record unchanged; a refusal for an undecided file that names an earlier decision dropped for it; an earlier decision kept for an unchanged file, dropped for a changed file or requirement, and reported for a file that left the scope; and carriedDecisions on absent, malformed and unbound earlier records.

A false pass would be a test that checks only the result's counts, so a record that is invalid, staged or overwritten on refusal still reads as written, or a carry test whose file never changes.