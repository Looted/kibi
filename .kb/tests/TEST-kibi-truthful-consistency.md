---
title: Consumer CLI reports exact strict-bound conflicts and incomplete contradiction analysis for unmodeled clauses
status: passing
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - contradictions
  - prolog
  - requirement-proof
  - truthful-consistency
  - e2e
id: TEST-kibi-truthful-consistency
type: test
priority: must
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-truthful-consistency
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-truthful-consistency
    target: default
    native_id: packages/cli/tests/consumer/truthful-consistency.test.ts::truthful consistency through the kibi CLI::reports incomplete analysis for unmodeled clauses and exact strict-bound conflicts
    source_file: packages/cli/tests/consumer/truthful-consistency.test.ts
    line: 29
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8c1eeff8e0050d83addf2f34
    test_id: TEST-kibi-truthful-consistency
    scope: end_to_end
    outcome: passed
    code_snapshot: 801ae0e059be986033d57267a49f3e8dd86541e90b238c639553028d9d9e4d57
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T15:33:12.399Z'
    finished_at: '2026-12-19T16:14:53.086Z'
    artifact_digest: 1831542d2ca3d9f4068c60e2d7086af65053dc0b49ec5923d66f6d1987af0f54
    contract_hash: e060aa82364e1c1b06165c283c6be7cc950de5f88d8f3dddfb0cbba51dade393
    binding_hash: 730ab613e0d3ee1f0cf227811ca464a02be720e506cfc3082858e589f64bac21
    fingerprint: 7259acbf086de08b71f7b8bb412e9031c23a53f00de66dc986b576385f26be14
    fingerprint_components:
      contract: e060aa82364e1c1b06165c283c6be7cc950de5f88d8f3dddfb0cbba51dade393
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: d48d5c52546882d3fb0897297f7d80ac368f9580f231fca66f2cbf4b63d546ac
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-truthful-consistency
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
# Consumer CLI reports exact strict-bound conflicts and incomplete contradiction analysis for unmodeled clauses

In a fresh `kibi init` workspace, `packages/cli/tests/consumer/truthful-consistency.test.ts` authors a requirement whose numeric clause is grounded and whose review clause stays an ontology gap (ledger from `kibi semantic-advisor`), then drives the built CLI: `kibi coverage` reports the contradiction stage as `unresolved` / `analysis_incomplete` with `contradiction_check_incomplete`; after adding `remaining = 0` and `remaining >= 0` requirements, `kibi check --rules domain-contradictions` reports exactly the `gt 0 vs eq 0` pair and `kibi coverage` reports `conflict_found` only for the conflicting requirement.

The `kb_truthful_consistency` plunit unit in `packages/core/tests/kb.plt` covers interval entailment and rule-pair classification directly.
