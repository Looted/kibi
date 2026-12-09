---
title: The commit that restated a requirement puts it in doubt
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:39.011Z'
id: SCEN-NEG-doubt-anchor-restated-statement
type: scenario
---
Given a requirement whose code changed in the same commit that restated it, when Kibi would show it in doubt because of that commit, then Kibi refuses that outcome and anchors on the restating commit; an edit that keeps the statement does not move the anchor. packages/agent-core/tests/code-drift.test.ts exercises it.