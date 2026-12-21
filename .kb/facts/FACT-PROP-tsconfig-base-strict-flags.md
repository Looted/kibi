---
title: Zero TypeScript configurations bypass tsconfig.base.json or root project references
status: active
fact_kind: property_value
subject_key: build.tsconfig_graph
property_key: unreferenced_or_unextended_tsconfigs
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-2A72D4714CAF02B8
claim_text: Every repository TypeScript configuration must extend tsconfig.base.json without disabling strict or noImplicitAny checks or using over-broad src/**/*test* excludes, and root tsconfig.json project references must reach every configuration for incremental tsc -b typechecking
origin:
  kind: agent
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-21T20:11:36.813Z'
id: FACT-PROP-tsconfig-base-strict-flags
type: fact
---
Every tsconfig*.json in the repository extends tsconfig.base.json and is reachable from root tsconfig.json#references without disabling strict/noImplicitAny or excluding src/**/*test*.