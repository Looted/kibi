---
title: The old reason is carried into the new requirement though a cited dropsReason ends it
status: active
expects: rejection
tags:
  - negative-path
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T01:57:24.606Z'
id: SCEN-NEG-supersede-cited-drop-ends-reason
type: scenario
---
Given a supersede call whose dropsReason is quoted in origin.ref, when the new requirement still carries the old reason, the test's assertion on the new requirement's reason fails.