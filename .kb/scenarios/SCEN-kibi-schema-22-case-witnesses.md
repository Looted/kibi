---
title: The schema 22 upgrade rewrites nothing and warns that older releases quarantine a test with case_witnesses
status: active
expects: success
priority: should
tags:
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-17T18:38:04.134Z'
id: SCEN-kibi-schema-22-case-witnesses
type: scenario
---
Given a knowledge base at schema 21, when kibi migrate previews or applies the upgrade to schema 22, then no file is rewritten and the note says that a proof receipt can record case_witnesses and that releases before schema 22 quarantine the test, so everyone on the project needs this release or later. packages/cli/tests/utils/schema-version.test.ts and packages/cli/tests/migrate-mutation.test.ts exercise it.