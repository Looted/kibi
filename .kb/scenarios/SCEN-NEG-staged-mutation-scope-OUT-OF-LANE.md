---
title: Staged mutation check does not mutate files no Stryker lane gates
status: active
tags:
  - mutation
  - pre-commit
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:22.575Z'
id: SCEN-NEG-staged-mutation-scope-OUT-OF-LANE
type: scenario
---
Given a commit that stages nothing, or only a document no Stryker lane mutates, when the pre-commit mutation check runs, then it exits 0 within two seconds and does not start Stryker: no report and no sandbox directory appear.