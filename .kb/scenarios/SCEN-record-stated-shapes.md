---
title: kb_record reads near-miss shapes and takes a passed title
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
Given a kb_record call whose code is "src/keys.ts#rotate" or one {file, symbol} object, whose reason is rationale and whose words are origin.ref, with type and tags beside them, when kb_record runs, then it records the requirement the canonical input records, ignores type and tags, and shows normalizedInput and aliasesApplied. A title passed with the call is recorded trimmed, and names the id, instead of the derived one. packages/cli/tests/operations-mutation/mutation/record-execute.test.ts, record-input.test.ts and packages/cli/tests/consumer/record-equivalence.test.ts exercise it.
