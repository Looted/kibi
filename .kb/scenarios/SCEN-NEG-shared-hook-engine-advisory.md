---
title: A hook call is held by a direct .kb edit or a broken state store
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:35.621Z'
id: SCEN-NEG-shared-hook-engine-advisory
type: scenario
---
A direct edit under `.kb/`, or state that cannot be written, makes the engine block, ask or throw, and the session stops at its hook.