---
title: Fails the pull request on a surviving or uncovered mutant in its own changed lines
status: active
text_ref: scripts/staged-mutation.ts
tags:
  - ci
  - mutation
fact_kind: property_value
subject_key: kibi.repository.ci_staged_mutation_backstop
property_key: fails_pull_request_on_survivor_or_uncovered
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-058E0E43C2514011
claim_text: The ci-required check must fail a pull request when any mutant in the lines the pull request changes in a module a Stryker lane gates survives or is not covered by a test, judged over the pull request's own changes against its merge base with the base branch
claim_span_start: 0
claim_span_end: 258
origin:
  kind: agent
  recorded_at: '2026-12-20T06:50:19.592Z'
id: FACT-ci-staged-mutation-backstop-fails-on-survivor
type: fact
---
ci-required fails the pull request when a mutant in the lines it changes in a gated module survives or no test covers it, judged against the merge base with the base branch.