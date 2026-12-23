---
title: The schema 23 upgrade does not warn about older releases
status: active
expects: rejection
priority: should
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:48.685Z'
id: SCEN-NEG-kibi-schema-23-domain-coverage
type: scenario
---
Given a knowledge base at schema 22, when the upgrade to schema 23 would print no note about older releases, then Kibi refuses that outcome: the step writes nothing, it is the only step a schema 22 knowledge base runs, and its note is printed in the dry run and the apply. packages/cli/tests/migrate-mutation.test.ts exercises it.
