---
title: A planned symbol becomes active once its declaration is written
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T21:11:45.763Z'
id: SCEN-kibi-planned-symbol-link
type: scenario
---
Given a planned implementedBy entry for a method and a function that are not written yet, when they are written and kibi sync --refresh-symbol-coordinates runs, then both symbols are active; a plain kibi sync leaves them pending.
