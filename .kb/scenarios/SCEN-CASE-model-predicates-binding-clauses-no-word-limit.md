---
title: A participant limit of zero words fails the binding check
status: active
expects: rejection
tags:
  - negative-path
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-12-31T02:37:41.559Z'
id: SCEN-CASE-model-predicates-binding-clauses-no-word-limit
type: scenario
---
Given the claim "Guests must not delete archived pages.", when predicate modeling matches the permission_rule schema, then the one-word actor guest keeps its extracted binding, so a participant limit of zero words, which unbinds it, fails the check.

The test case packages/cli/tests/operations/predicate-binding-placeholders.test.ts "a short extracted noun still binds the actor" exercises it.