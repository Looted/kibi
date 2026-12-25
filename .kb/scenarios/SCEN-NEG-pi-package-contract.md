---
title: 'Refused: the package leaves out a canonical skill or its extension'
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:33:52.735Z'
text_ref: REQ-pi-package-contract
tags:
  - negative-path
id: SCEN-NEG-pi-package-contract
type: scenario
---
Given a package whose manifest names no extension or whose skills differ from the canonical set, the contract test fails.