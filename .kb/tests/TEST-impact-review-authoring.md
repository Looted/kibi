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
    receipt_id: PR-37db38a3ccbc7318085e2652
    test_id: TEST-impact-review-authoring
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 7195e68aa4e6c549b45dcd5595cff5da30d0bf35eeed2b9c95e52e8394e5338b
    binding_hash: 76b27ea944fb5f6518f8a41b595ca7472d2ab5785ddd5e64ff5c46661c7b089f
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