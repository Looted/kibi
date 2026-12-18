---
title: A commit that links new code is refused until each sibling rule has a current verdict
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:43.526Z'
tags:
  - commit-gate
  - sibling-rules
id: SCEN-sibling-rules-commit-needs-verdicts
type: scenario
---
Given a commit that links a new symbol to a requirement while two other current requirements share its subject, when the commit gate runs, it lists both and refuses the commit; once each has a sibling_holds verdict with a test that covers the symbol, or a sibling_not_applicable verdict with a reason, the commit passes.