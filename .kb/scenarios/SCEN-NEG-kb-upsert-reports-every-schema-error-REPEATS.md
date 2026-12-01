---
title: A schema rejection that repeats one error is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:37.406Z'
id: SCEN-NEG-kb-upsert-reports-every-schema-error-REPEATS
type: scenario
---
Given a requirement that carries fact_kind, a field only facts may carry, when the rejection also reports the type-restriction branch error or fact_kind's allowed values, then the golden case in packages/cli/tests/operations-mutation/mutation/validation.test.ts fails, because the field has to be removed either way.
