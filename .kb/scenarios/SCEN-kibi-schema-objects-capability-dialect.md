---
title: Another dialect is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T21:37:50.694Z'
id: SCEN-kibi-schema-objects-capability-dialect
type: scenario
---
Given a kibi.schemas entry whose dialect is mysql, when the host validates the configuration, then it is refused.