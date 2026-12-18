---
title: Blocks the commit on a surviving mutant, an uncovered mutant or the time limit
status: active
fact_kind: property_value
subject_key: kibi.repository.staged_mutation_check
property_key: blocks_on_survivor_uncovered_or_timeout
operator: eq
value_type: bool
value_bool: true
text_ref: scripts/staged-mutation.ts
claim_key: CLAIM-D2ADC9A27D18988C
claim_text: The pre-commit mutation check must block the commit when a mutant on those lines survives, when no test covers it, or when the check exceeds its time limit
claim_span_start: 0
claim_span_end: 155
canonical_key: kibi.repository.staged_mutation_check.blocks_on_survivor_uncovered_or_timeout.eq.true
origin:
  kind: agent
  recorded_at: '2026-12-18T16:01:30.408Z'
id: FACT-staged-mutation-blocks-survivor-uncovered-timeout
type: fact
---
