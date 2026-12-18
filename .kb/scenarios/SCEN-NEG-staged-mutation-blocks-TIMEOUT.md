---
title: Staged mutation check fails closed when it exceeds its time limit
status: active
tags:
  - mutation
  - pre-commit
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:26.006Z'
id: SCEN-NEG-staged-mutation-blocks-TIMEOUT
type: scenario
---
Given a commit with a mutant to test and KIBI_STAGED_MUTATION_TIMEOUT set to 1 second, when the pre-commit mutation check runs, then it stops Stryker's process group, names the modules in scope, exits 1 and leaves no sandbox or running process behind. It never lets the commit through unchecked.