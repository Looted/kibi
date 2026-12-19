---
title: The schema 23 upgrade rewrites nothing and warns that older releases ignore domain_source
status: active
expects: success
priority: should
tags:
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:46.456Z'
id: SCEN-kibi-schema-23-domain-coverage
type: scenario
---
Given a knowledge base at schema 22, when kibi migrate previews or applies the upgrade to schema 23, then no file is rewritten and the note says that a set fact can name a code-read domain and that releases before schema 23 ignore it, so everyone on the project needs this release or later. packages/cli/tests/utils/schema-version.test.ts and packages/cli/tests/migrate-mutation.test.ts exercise it.
