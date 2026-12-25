---
title: A declaration local to a function body is not reported
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T04:54:44.265Z'
id: SCEN-NEG-declaration-symbols-LOCAL
type: scenario
---
Given a function whose body declares a local class, function and value, when the file is analyzed, then only the enclosing function is returned.

packages/plugin-treesitter/tests/declaration-languages.test.ts exercises it.
