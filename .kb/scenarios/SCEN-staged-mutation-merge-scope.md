---
title: Staged mutation check on a merge mutates only a line written while merging
status: active
tags:
  - mutation
  - pre-commit
origin:
  kind: agent
  recorded_at: '2026-12-19T13:59:56.000Z'
id: SCEN-staged-mutation-merge-scope
type: scenario
---
Given a merge in progress whose merged branch added an untested branch to packages/cli/src/decision-firmness.ts, when the merge result also gets a new untested line written while merging, then the pre-commit mutation check mutates only that new line, lists survivors only on it and exits 1. The end-to-end test merges two branches in a throwaway clone and reads the listed mutants.