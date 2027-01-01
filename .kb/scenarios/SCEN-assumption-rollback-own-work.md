---
title: An assumption rolls back only its own work
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:31.712Z'
id: SCEN-assumption-rollback-own-work
type: scenario
---
Given a firm requirement recorded over code a fix changed, when an assumption names that fix or prose as its rollback, then it is refused, and the warnings give the command that drops the uncommitted change or reverts the work's own commit.