---
title: Migrations that do not run never pass the commit check
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T16:23:23.185Z'
id: SCEN-NEG-kibi-staged-schema-object-gate
type: scenario
---
Given a linked policy, when the staged migrations do not run or the SQL plugin is missing, then the staged check blocks the commit.