---
title: A shared test never refuses the write
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:10:26.358Z'
id: SCEN-NEG-requirement-write-list-up-three-current-c2
type: scenario
---
Given a test shared by current requirements, when another is linked to it, then the write is not refused.
