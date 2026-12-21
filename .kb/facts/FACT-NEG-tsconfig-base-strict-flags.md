---
title: One or more TypeScript configurations bypass tsconfig.base.json or root project references
status: active
fact_kind: property_value
subject_key: build.tsconfig_graph
property_key: unreferenced_or_unextended_tsconfigs
operator: gt
value_type: int
value_int: 0
tags:
  - negative-path
  - typescript
origin:
  kind: agent
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-21T20:11:41.389Z'
id: FACT-NEG-tsconfig-base-strict-flags
type: fact
---
Counterfactual negative-path state in which a tsconfig*.json omits tsconfig.base.json, disables noImplicitAny, uses src/**/*test* excludes, or is unreachable from root tsconfig.json#references.