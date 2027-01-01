---
title: kb_model gives no hashed id to a new requirement
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:08:46.616Z'
id: SCEN-NEG-kb-model-give-strict-requirement-was
type: scenario
---
Given a strict claim with no requirementId, when kb_model plans the write set, then the requirement does not get a REQ-AUTO id and no fact is titled key = value.
