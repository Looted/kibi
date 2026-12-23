---
title: An allow-listed method is answered and no J frame text runs as a goal
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T23:02:35.411Z'
tags: []
id: SCEN-prolog-typed-rpc-allow-list
type: scenario
---
Given a running query server, when a J frame names a method on the allow-list, then the method is answered, and no text of any J frame is run as a Prolog goal.