---
title: A malformed snapshot is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T21:37:57.787Z'
id: SCEN-kibi-schema-objects-capability-result
type: scenario
---
Given a snapshot that lists an object twice, without a definition or with a file that was not passed, when the host validates it, then it is refused.