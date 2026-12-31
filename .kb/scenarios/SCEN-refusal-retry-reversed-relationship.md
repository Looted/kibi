---
title: A refused reversed relationship is retried from the entity that owns it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:40:38.748Z'
id: SCEN-refusal-retry-reversed-relationship
type: scenario
---
Given a kb_upsert of a fact that sends requires_property from a requirement to the fact, when it is refused, then the retry input is one upsert of the requirement with the fact in plannedFacts; a stored symbol's implements link sent on its requirement is retried as implementedBy, and another reversed link as an upsert of its owner.