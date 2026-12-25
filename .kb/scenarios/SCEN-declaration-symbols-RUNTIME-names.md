---
title: A name known only at run time makes the file partial
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T05:27:15.277Z'
id: SCEN-declaration-symbols-RUNTIME-names
type: scenario
---
Given Lua, Elixir or PowerShell code that declares something under a name computed at run time, when the file is analyzed, then the result is partial and a diagnostic names the line.
