---
title: A part whose leaving out would move a declaration is not left out
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T20:41:02.688Z'
id: SCEN-cfamily-staged-refuses-moving-part
type: scenario
---
Given a C++ file in which leaving a part out would move a declaration out of its class, when the staged check runs, then the part is not left out and the file is refused as partly analyzed.