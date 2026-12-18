---
title: The schema 22 upgrade rewrites files or does not warn about older releases
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T18:38:05.577Z'
id: SCEN-NEG-kibi-schema-22-case-witnesses
type: scenario
---
Given a knowledge base at schema 21, when the upgrade to schema 22 would rewrite a file or print no note about older releases, then Kibi refuses that outcome: the step writes nothing, it is the only step a schema 21 knowledge base runs, and its note is printed in the dry run and the apply. packages/cli/tests/migrate-mutation.test.ts exercises it.