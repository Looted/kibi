---
title: Unreferenced tsconfigs, noImplicitAny:false overrides, or src/**/*test* excludes fail contract checks
status: active
expects: rejection
tags:
  - negative-path
  - typescript
origin:
  kind: agent
  ref: 'Maintainer approval (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-23T10:54:54.378Z'
id: SCEN-NEG-tsconfig-strict-and-project-references
type: scenario
---
Given a tsconfig*.json that fails to extend tsconfig.base.json, sets noImplicitAny:false, uses src/**/*test* in exclude, or is omitted from root tsconfig.json#references, when the tsconfig contract suite evaluates the repository configurations, then it rejects the drift naming the offending configuration.