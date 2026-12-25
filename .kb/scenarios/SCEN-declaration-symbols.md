---
title: A declaration file yields its types, functions and methods
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T04:54:42.946Z'
id: SCEN-declaration-symbols
type: scenario
---
Given a Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell or Zig file that declares types, functions and methods, when the file is analyzed, then each is returned as a symbol under the names that enclose it.

packages/plugin-treesitter/tests/declaration-languages.test.ts exercises it.
