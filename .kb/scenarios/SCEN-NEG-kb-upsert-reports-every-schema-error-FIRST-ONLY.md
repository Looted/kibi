---
title: A schema rejection that names only the first failing field is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:51.335Z'
id: SCEN-NEG-kb-upsert-reports-every-schema-error-FIRST-ONLY
type: scenario
---
Given a requirement payload missing several required fields, when the kb_upsert rejection names only the first one (or repeats an error another one already states), then the golden cases in packages/cli/tests/operations-mutation/mutation/validation.test.ts fail.
