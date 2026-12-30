---
title: A merge that breaks or drops a link is refused at commit
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:02:56.727Z'
id: SCEN-kibi-staged-merge-judged
type: scenario
---
Given a pending merge that leaves a link with a missing endpoint, or drops an implements link to a firm requirement, when kibi check --staged runs, then it exits non-zero with a finding that names what the merge broke or dropped.