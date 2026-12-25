---
title: A file with a hidden name is not reported as whole
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T13:31:40.822Z'
id: SCEN-NEG-declaration-symbol-names-WHOLE
type: scenario
---
Given Lua, Elixir or PowerShell code that declares something under a name computed at run time, when the file is analyzed, then the result is not reported as whole.

packages/plugin-treesitter/tests/declaration-languages.test.ts exercises it.
