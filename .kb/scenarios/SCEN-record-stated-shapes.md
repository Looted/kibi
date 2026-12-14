---
title: 'REQ-kb-record-accepts-stated-shapes: happy path'
status: active
expects: success
priority: must
tags:
  - capture
  - agent-writes
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:04.323Z'
id: SCEN-record-stated-shapes
type: scenario
---
Given a kb_record call whose code is "src/keys.ts#rotate" or one {file, symbol} object, whose reason is rationale and whose words are origin.ref, with type, title and tags beside them, when kb_record runs, then it records the requirement the canonical input records, ignores type, title and tags, and shows normalizedInput and aliasesApplied. packages/cli/tests/operations-mutation/mutation/record-execute.test.ts and record-input.test.ts exercise it.
