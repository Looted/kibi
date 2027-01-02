---
title: kibi migrate changes only title lines
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:13:02.084Z'
id: SCEN-NEG-kibi-migrate-write-again-unchanged-text
type: scenario
---
Given the same files, when kibi migrate --yes runs, then no other line of them is changed and a second run retitles nothing.
