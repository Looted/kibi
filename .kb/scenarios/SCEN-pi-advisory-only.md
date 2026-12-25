---
title: Calls go on, and other projects see nothing
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T02:36:58.041Z'
id: SCEN-pi-advisory-only
type: scenario
---
Given a Pi session, when a firm or .kb/ edit runs, then no call is blocked; in a directory without .kb/ no event adds text or writes a file.