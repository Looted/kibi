---
title: A schema rejection names every failing field at once
status: active
expects: success
tags:
  - mcp
  - kb_upsert
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:48.901Z'
priority: should
id: SCEN-kb-upsert-reports-every-schema-error
type: scenario
---
Given a requirement whose proof_contract misses version, integration, required_proofs and success_policy and carries an unknown property, when kb_upsert validates it, then one rejection names all four missing fields and the unknown property. packages/cli/tests/operations-mutation/mutation/validation.test.ts exercises it.
