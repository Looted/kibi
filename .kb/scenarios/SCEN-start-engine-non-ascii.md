---
title: 'REQ-kibi-start-swi-prolog-engine-workspace: happy path'
status: active
expects: success
tags:
  - write-routes
origin:
  kind: agent
  recorded_at: '2026-12-20T01:34:23.465Z'
id: SCEN-start-engine-non-ascii
type: scenario
---
Given a workspace whose folder name has non-ASCII letters and a process locale that is POSIX, C or unset, when a Kibi command starts the SWI-Prolog engine, then the engine starts and answers. The utf8-transport unit and integration tests and the awkward-point consumer suite run it.
