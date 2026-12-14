---
title: A value REQ-first-write-fields-in-instructions forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:09.378Z'
id: SCEN-NEG-first-write-fields-in-instructions
type: scenario
---
Given an input line that names a field the operation's input schema no longer has, when the lines are built, then building them fails instead of printing the stale field, so no line is ever typed by hand. input-shapes.test.ts exercises it.