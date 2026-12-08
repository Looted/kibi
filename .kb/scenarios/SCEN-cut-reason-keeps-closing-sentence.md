---
title: A cut reason keeps its closing sentence
status: active
expects: success
priority: should
tags:
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-08T17:21:21.619Z'
id: SCEN-cut-reason-keeps-closing-sentence
type: scenario
---
Given a requirement whose reason runs past the limit and ends on 'for now, since nobody is on the enterprise plan', when an agent searches for it or edits its code, then the reason shown keeps the opening sentences that fit, an ellipsis and that closing sentence, within the limit. packages/agent-core/tests/snippets.test.ts and packages/cli/tests/search-answer-mutation.test.ts exercise it.