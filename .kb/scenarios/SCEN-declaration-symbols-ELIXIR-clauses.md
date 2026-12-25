---
title: Elixir clauses of one function are one symbol
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T13:16:31.955Z'
id: SCEN-declaration-symbols-ELIXIR-clauses
type: scenario
---
Given an Elixir module that defines a function with two clauses of one arity, when the file is analyzed, then one function symbol spans both clauses.

packages/plugin-treesitter/tests/declaration-languages.test.ts exercises it.
