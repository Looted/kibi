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
    receipt_id: PR-9dec21a0d395220b24948ca6
    test_id: TEST-impact-review-authoring
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 7195e68aa4e6c549b45dcd5595cff5da30d0bf35eeed2b9c95e52e8394e5338b
    binding_hash: 3994791e60116e27d034c0f93d707ae51e9d6ce8f9830b58a892a64d13c66d2c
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