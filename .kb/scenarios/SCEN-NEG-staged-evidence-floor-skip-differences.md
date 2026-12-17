---
title: A document named otherwise makes the store-copy skip drop a finding the full store copy raises
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-17T00:11:59.504Z'
id: SCEN-NEG-staged-evidence-floor-skip-differences
type: scenario
---
Given a synced requirement whose document is not named for its id, when the staged check lowers its approval, a skip that judges by file names finds nothing where the full store copy finds agent-requirement-unapproved-implemented, which fails the test's assertion.