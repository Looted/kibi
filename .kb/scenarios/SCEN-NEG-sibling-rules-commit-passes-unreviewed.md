---
title: A commit that links new code passes with a sibling rule that has no current verdict
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:45.013Z'
tags:
  - negative-path
  - commit-gate
  - sibling-rules
id: SCEN-NEG-sibling-rules-commit-passes-unreviewed
type: scenario
---
Given a commit that links a new symbol to a requirement and a sibling rule whose verdict is missing, or stale because the code or the requirement changed after it, when the commit gate lets the commit through, the test assertions on the gate findings fail.