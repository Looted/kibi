---
title: A rollback naming a commit that is not the work's own is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T23:36:52.370Z'
id: SCEN-NEG-assumption-rollback-own-work
type: scenario
---
Given a firm requirement recorded over code a fix changed, when an assumption names that fix, prose or an unknown commit as its rollback, then the review is refused and no assumption is recorded.