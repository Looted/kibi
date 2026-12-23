---
title: A J frame naming an unlisted method is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-22T23:02:37.448Z'
tags:
  - negative-path
id: SCEN-NEG-prolog-typed-rpc-allow-list
type: scenario
---
Given a running query server, when a J frame names a method that is not on the allow-list, including one written as a Prolog goal, then the request is refused with unknown_method and the process stays usable.