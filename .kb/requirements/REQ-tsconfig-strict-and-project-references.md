---
title: Repository TypeScript configurations extend tsconfig.base.json and build via tsc -b project references
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: Every repository TypeScript configuration must extend tsconfig.base.json without disabling strict or noImplicitAny checks or using over-broad src/**/*test* excludes, and root tsconfig.json project references must reach every configuration for incremental tsc -b typechecking.
origin:
  kind: agent
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-21T20:12:01.019Z'
rationale: Thirty-four standalone tsconfig files previously duplicated compiler flags, weakened noImplicitAny in packages/vibe, excluded non-test production files matching src/**/*test* such as command-test-report.ts, omitted packages/runtime, plugin-* test suites, and scripts/tests/*.ts from typechecking, and spawned thirty serial tsc invocations with redundant package rebuilds.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 38bb5a2c0ceb992aac148a43012f8b07ed4d99b0b8a9ee65cb2cd992d59582a2
semantic_inventory:
  - claim_key: CLAIM-2A72D4714CAF02B8
    claim_text: Every repository TypeScript configuration must extend tsconfig.base.json without disabling strict or noImplicitAny checks or using over-broad src/**/*test* excludes, and root tsconfig.json project references must reach every configuration for incremental tsc -b typechecking
    role: normative
    status: modeled
    span:
      start: 0
      end: 274
logic_claims:
  - CLAIM-2A72D4714CAF02B8
id: REQ-tsconfig-strict-and-project-references
type: req
---
Every repository TypeScript configuration must extend tsconfig.base.json without disabling strict or noImplicitAny checks or using over-broad src/**/*test* excludes, and root tsconfig.json project references must reach every configuration for incremental tsc -b typechecking.

## Context

Thirty-four standalone tsconfig files previously duplicated compiler flags, weakened noImplicitAny in packages/vibe, excluded non-test production files matching src/**/*test* such as command-test-report.ts, omitted packages/runtime, plugin-* test suites, and scripts/tests/*.ts from typechecking, and spawned thirty serial tsc invocations with redundant package rebuilds.

## Source

> Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.
