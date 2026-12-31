---
title: A participant limit of one word fails the binding check
status: active
expects: rejection
tags:
  - negative-path
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-12-31T02:37:31.903Z'
id: SCEN-CASE-model-predicates-binding-clauses-one-word-limit
type: scenario
---
Given the claim "Guests must not delete archived pages.", when predicate modeling matches the permission_rule schema, then the two-word resource archived_page keeps its extracted binding, so a participant limit of one word, which unbinds it, fails the check.

The test case packages/cli/tests/operations/predicate-binding-placeholders.test.ts "a short extracted noun still binds the actor" exercises it.