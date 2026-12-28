---
title: A surviving mutant from a commit that skipped the hook lets the pull request through
status: active
text_ref: scripts/staged-mutation.ts
tags:
  - ci
  - mutation
  - negative-path
fact_kind: property_value
subject_key: kibi.repository.ci_staged_mutation_backstop
property_key: surviving_changed_mutants_fail_pull_request
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  recorded_at: '2026-12-20T06:50:22.338Z'
id: FACT-NEG-ci-staged-mutation-backstop-SKIPPED-HOOK
type: fact
---
The outcome the backstop exists to prevent: a pull request whose commit skipped the pre-commit hook merges with a surviving mutant in its changed lines.