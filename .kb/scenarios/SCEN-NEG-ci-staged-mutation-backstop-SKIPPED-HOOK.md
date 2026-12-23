---
title: A commit that skipped the hook cannot land a surviving mutant through a pull request
status: active
tags:
  - ci
  - mutation
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-20T06:50:26.426Z'
id: SCEN-NEG-ci-staged-mutation-backstop-SKIPPED-HOOK
type: scenario
---
Given a pull request whose commits were made with git commit --no-verify or on a branch cut before the hook existed, and whose changed lines in a gated module hold a surviving mutant, when CI runs, then ci-staged-mutation exits 1 and ci-required fails; KIBI_STAGED_MUTATION=0 does not skip the branch check. It never lets the pull request merge unchecked.