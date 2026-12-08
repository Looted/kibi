---
title: The schema 21 upgrade rewrites files or does not warn about older releases
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:24.631Z'
id: SCEN-NEG-kibi-schema-21-rests-on
type: scenario
---
Given a knowledge base at schema 20, when the upgrade to schema 21 would rewrite a file or print no note about older releases, then Kibi refuses that outcome: the step writes nothing and its note is printed in the dry run and the apply. packages/cli/tests/migrate-mutation.test.ts exercises it.