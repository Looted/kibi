---
title: Staged mutation check blocks a commit with a surviving mutant and passes a fully killed change
status: active
tags:
  - mutation
  - pre-commit
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:24.279Z'
id: SCEN-staged-mutation-blocks
type: scenario
---
Given a commit that stages a new branch no test asserts, when the pre-commit mutation check runs, then it exits 1 and lists each surviving or uncovered mutant with its file, line, mutator and replacement. Given a commit whose mutants every mapped test kills, then it exits 0 with a one-line summary. KIBI_STAGED_MUTATION=0 skips the check with a notice.