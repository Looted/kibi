---
title: 'Refused: a read of linked code shows no requirement'
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:35:05.456Z'
text_ref: REQ-pi-requirement-context
tags:
  - negative-path
id: SCEN-NEG-pi-requirement-context
type: scenario
---
Given a Kibi workspace where a Pi read of linked code returns only the file, the outcome is rejected and the hook test fails.