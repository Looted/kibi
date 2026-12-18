---
title: Staged mutation check mutates the changed lines of a gated module and runs its mapped tests
status: active
tags:
  - mutation
  - pre-commit
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:20.622Z'
id: SCEN-staged-mutation-scope
type: scenario
---
Given a commit that stages a new branch in packages/cli/src/decision-firmness.ts, a module the main Stryker lane gates, when the pre-commit mutation check runs, then Stryker mutates only the changed line and runs only the tests the lane maps to that module. Given a commit that stages a change to that module's own test file, then the whole module is mutated against that test. The end-to-end test stages both changes in a throwaway clone and reads the listed mutants and the mutant count.