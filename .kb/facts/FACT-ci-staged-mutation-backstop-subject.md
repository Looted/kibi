---
title: Kibi CI staged mutation backstop
status: active
text_ref: scripts/staged-mutation.ts
tags:
  - strict-modeling
  - lane:strict
  - fact:subject
  - ci
  - mutation
fact_kind: subject
subject_key: kibi.repository.ci_staged_mutation_backstop
canonical_key: kibi.repository.ci_staged_mutation_backstop
origin:
  kind: agent
  recorded_at: '2026-12-20T06:50:17.366Z'
id: FACT-ci-staged-mutation-backstop-subject
type: fact
---
How a pull request into develop is checked against the Stryker lanes in CI: which of its changed lines are mutated, against which merge base, and when ci-required fails.