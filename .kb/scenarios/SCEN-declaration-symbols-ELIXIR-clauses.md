---
title: Elixir clauses of one function are one symbol
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T05:27:13.893Z'
id: SCEN-declaration-symbols-ELIXIR-clauses
type: scenario
---
Given an Elixir module that defines a function with two clauses of one arity, when the file is analyzed, then one function symbol spans both clauses.
