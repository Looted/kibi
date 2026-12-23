---
title: All workspace, test, script, and E2E tsconfigs extend tsconfig.base.json and join tsc -b
status: active
expects: success
tags:
  - typescript
origin:
  kind: agent
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-21T20:11:46.479Z'
id: SCEN-tsconfig-strict-and-project-references
type: scenario
---
Given tsconfig.base.json and all workspace, test, script, and E2E tsconfig*.json files, when the tsconfig contract suite runs, then every config extends tsconfig.base.json, workspace packages set composite, published packages emit no declaration maps, packages/vibe enforces strict noImplicitAny/noUncheckedIndexedAccess/exactOptionalPropertyTypes, and root tsconfig.json#references reaches every config.