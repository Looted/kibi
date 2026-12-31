---
title: kb_prepare_impact_review returns compact, paged, named-evidence preparations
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
    - symbol_id: SYM-test-impact-review-compact-preparation
      target: default
  success_policy: all_required_first_attempt
id: TEST-impact-review-compact-preparation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-125101abd641bc0322a77491
    test_id: TEST-impact-review-compact-preparation
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:51.995Z'
    finished_at: '2026-12-31T17:54:17.544Z'
    artifact_digest: 8d815c2fb4048df68902d744d33740650a5c4a6377da00cb5b1b31e02d285aa5
    contract_hash: 9edc60925b730af798bdd59cbd29c9c29eb9a0c8bd9df7ba4eef8b943f6794bd
    binding_hash: f24133336d849ff31c527d028a8a8ea3859016d9d0c6d54172d5adfe3a0a2db5
    fingerprint: 48e0ecf832e6c444d039d911ff8ddeb89f31210606dc5a42e4257fe6620b7bbf
    fingerprint_components:
      contract: 9edc60925b730af798bdd59cbd29c9c29eb9a0c8bd9df7ba4eef8b943f6794bd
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
      - symbol_id: SYM-test-impact-review-compact-preparation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kb_prepare_impact_review on real staged and diff Git repositories (packages/cli/tests/traceability/impact-review-preparation.test.ts): one row per captured file with its status, disposition, analysis status, requirement ids and pending obligations; each scoped requirement once with its before and after fingerprints; complete evidence and requirement context only for named paths, and a refusal for a path outside the inventory; an offset page that keeps the whole scope's fingerprint and file count with the requirements and obligations of its own rows; the authoring pointer to kb_author_impact_review and the kibi-commit-review schema resource, which equals the shipped schema. It runs the same projection against fixed inputs (packages/cli/tests/public-mutation/operations/impact-review-preparation.mutation.test.ts) and the rows cut of a large preparation through the shared fitter (packages/cli/tests/public/operations/result-budget.test.ts).

A false pass would be a test that reads only the first page or only named paths, so a preparation that drops files from the scope or repeats requirements per file still reads as complete.