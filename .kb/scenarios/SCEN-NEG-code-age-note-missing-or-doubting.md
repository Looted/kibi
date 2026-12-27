---
title: A search that hides the code age or turns it into doubt is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T19:08:06.359Z'
id: SCEN-NEG-code-age-note-missing-or-doubting
type: scenario
---
Given a firm requirement recorded after its code, when kb_search or kb_query leaves out the note naming the commit, or marks the requirement in doubt because of it, then the assertions in packages/cli/tests/consumer/code-predates-record.test.ts fail.