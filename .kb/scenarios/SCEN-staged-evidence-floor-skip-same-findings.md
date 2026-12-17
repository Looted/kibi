---
title: The staged evidence floor judges a requirement the same with and without the store-copy skip, whatever its document is named
status: active
expects: success
tags:
  - check
  - staged
  - evidence-floor
origin:
  kind: agent
  recorded_at: '2026-12-16T23:28:08.320Z'
id: SCEN-staged-evidence-floor-skip-same-findings
type: scenario
---
Given a synced store that holds a requirement whose document is named for its id, one named for something else, and one with a legacy number, when the staged check removes a requirement's approval, the evidence floor finds the same thing with the store-copy skip as with the full store copy.