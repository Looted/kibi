---
title: A name the schema does not have cannot be linked
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T13:24:14.251Z'
id: SCEN-NEG-kibi-schema-object-link
type: scenario
---
Given migrations that create a policy, when a link names an object the migrations do not leave behind, or a misspelled one, then the write is refused with the nearest names.