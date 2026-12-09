---
title: A commit that restates a requirement anchors its code-change doubt
status: active
expects: success
priority: should
tags:
  - firmness
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-08T17:21:23.686Z'
id: SCEN-doubt-anchor-restated-statement
type: scenario
---
Given a requirement added before its code changed, when a later commit changes the code and restates the requirement in the same commit, then the requirement is not shown in doubt; a later commit that edits the record without changing its statement does not move the anchor. packages/agent-core/tests/code-drift.test.ts exercises it.