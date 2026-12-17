---
title: kibi supersede leaves the replaced requirement's reason out of the new one when a cited dropsReason ends it
status: active
expects: success
tags:
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T01:57:23.443Z'
id: SCEN-supersede-cited-drop-ends-reason
type: scenario
---
Given a replaced requirement with a recorded reason and a supersede call whose dropsReason is quoted in origin.ref, when the new requirement is written, its reason does not carry the old one.