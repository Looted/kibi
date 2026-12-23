---
title: A class-instance capability still reads its own state after validation
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:24:54.788Z'
id: SCEN-capability-method-receiver
type: scenario
---
Given a plugin that exports a capability as a class instance whose methods read instance fields
When the host validates the plugin and calls a method of a validated capability
Then the method runs with that instance as `this` and returns the value read from its fields