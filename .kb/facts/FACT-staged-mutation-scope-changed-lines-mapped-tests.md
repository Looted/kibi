---
title: Mutates only changed lines of lane-gated modules and runs only the lane's mapped tests
status: active
fact_kind: property_value
subject_key: kibi.repository.staged_mutation_check
property_key: mutates_only_changed_lines_with_mapped_tests
operator: eq
value_type: bool
value_bool: true
text_ref: scripts/staged-mutation.ts
claim_key: CLAIM-2E6BCB6EC009E000
claim_text: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, and run only the tests that lane maps to those modules
claim_span_start: 0
claim_span_end: 182
canonical_key: kibi.repository.staged_mutation_check.mutates_only_changed_lines_with_mapped_tests.eq.true
origin:
  kind: agent
  recorded_at: '2026-12-18T16:01:26.287Z'
id: FACT-staged-mutation-scope-changed-lines-mapped-tests
type: fact
---
