---
title: 'On a merge commit, lines mutated that a parent already contains: 0'
status: active
fact_kind: property_value
subject_key: kibi.repository.staged_mutation_check
property_key: merge_mutated_lines_a_parent_contains
operator: eq
value_type: int
value_int: 0
text_ref: scripts/staged-mutation.ts
claim_key: CLAIM-2084A8CE73EDCBBC
claim_text: On a merge commit, the pre-commit mutation check must mutate only the lines that differ from each of the commit's parents, counting a staged test file as changed only when it too differs from each parent
claim_span_start: 0
claim_span_end: 203
origin:
  kind: agent
  recorded_at: '2026-12-19T14:04:05.430Z'
id: FACT-staged-mutation-merge-lines-from-a-parent
type: fact
---
