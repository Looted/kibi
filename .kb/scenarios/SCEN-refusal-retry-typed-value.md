---
title: A refused mistyped fact value is retried in the field of its value_type
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:40:22.265Z'
id: SCEN-refusal-retry-typed-value
type: scenario
---
Given a property value fact that declares value_type int and sends value_string "365", when the write is refused, then its retry input holds value_int 365; a value that does not read as the declared type becomes a placeholder, and without a declared non-string type value_type follows the kind of the value sent.