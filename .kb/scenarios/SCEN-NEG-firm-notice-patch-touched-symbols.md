---
title: The notice for a patch names the firm requirements of functions it does not touch, or narrows a whole-file patch
status: active
expects: rejection
tags:
  - negative-path
  - hooks
  - firm
origin:
  kind: agent
  recorded_at: '2026-12-17T02:02:29.328Z'
id: SCEN-NEG-firm-notice-patch-touched-symbols
type: scenario
---
Given an apply_patch inside a function with no rule, when the notice names the rules of every other function in the file, or a patch that deletes the file names fewer, the tests' assertions on the named symbols fail.