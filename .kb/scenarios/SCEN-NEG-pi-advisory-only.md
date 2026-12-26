---
title: 'Refused: an edit is blocked or another project gets Kibi text'
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:37:07.486Z'
text_ref: REQ-pi-advisory-only
tags:
  - negative-path
id: SCEN-NEG-pi-advisory-only
type: scenario
---
Given an extension that returns a block for a tool call or adds text outside a Kibi workspace, the outcome is rejected and the hook test fails.