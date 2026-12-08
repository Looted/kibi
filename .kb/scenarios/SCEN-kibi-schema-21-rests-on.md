---
title: The schema 21 upgrade rewrites nothing and warns that older releases drop rests_on
status: active
expects: success
priority: should
tags:
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:23.573Z'
id: SCEN-kibi-schema-21-rests-on
type: scenario
---
Given a knowledge base at schema 20, when kibi migrate previews or applies the upgrade to schema 21, then no file is rewritten and the note says that a requirement can record rests_on and that releases before schema 21 drop it, so everyone on the project needs this release or later. packages/cli/tests/utils/schema-version.test.ts and packages/cli/tests/migrate-mutation.test.ts exercise it.