---
title: kb_record reads a why or dropsReason sent inside properties as the top-level field
status: active
expects: success
tags:
  - record
origin:
  kind: agent
  recorded_at: '2026-12-17T01:56:58.381Z'
id: SCEN-kb-record-reason-in-properties
type: scenario
---
Given a kb_record call that sends its why, or a dropsReason, inside properties, when the call runs, it is read as the field of the same name at the top level and the rule is recorded with that reason.