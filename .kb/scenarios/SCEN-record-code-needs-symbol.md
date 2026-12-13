---
title: A kb_record code entry that names only a file is refused with the file's declarations listed
status: active
expects: success
priority: must
tags:
  - capture
  - agent-writes
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:10.637Z'
id: SCEN-record-code-needs-symbol
type: scenario
---
Given a kb_record call whose code names only a file ("src/one.ts", "src/one.ts:42" or {file}) and the file has one declaration, when kb_record runs, then nothing is written and the refusal lists the file's declarations, and its retry input carries "<one of only>" as the symbol. packages/cli/tests/operations-mutation/mutation/record-execute.test.ts exercises it.
