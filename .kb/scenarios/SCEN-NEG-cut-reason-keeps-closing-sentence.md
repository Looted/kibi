---
title: A cut reason loses its closing sentence
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:29.908Z'
id: SCEN-NEG-cut-reason-keeps-closing-sentence
type: scenario
---
Given a reason that runs past the limit and ends on 'for now, since nobody is on the enterprise plan', when the shown reason would stop after the opening sentences, then Kibi refuses that outcome and keeps the closing sentence after an ellipsis, within the limit. packages/agent-core/tests/snippets.test.ts and packages/cli/tests/search-answer-mutation.test.ts exercise it.