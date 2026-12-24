---
title: A caller cannot give a validated capability method another receiver
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:44:33.771Z'
id: SCEN-NEG-capability-method-receiver-rebound
type: scenario
---
Given a validated capability of a project plugin
When a caller detaches one of its methods, or calls it with another object as `this`
Then the method still runs with the object the plugin exported, so the other receiver never reaches it