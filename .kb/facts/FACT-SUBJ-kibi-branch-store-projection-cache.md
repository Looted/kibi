---
title: The gitignored branch store projection cache of the staged gate
status: active
tags:
  - strict-modeling
  - lane:strict
  - fact:subject
  - cli
  - check
  - performance
fact_kind: subject
subject_key: kibi.branch_store.projection_cache
origin:
  kind: agent
  recorded_at: '2026-12-18T16:33:33.834Z'
id: FACT-SUBJ-kibi-branch-store-projection-cache
type: fact
---
The projection cache (`projection-cache.json` and `projection-cache.snapshot`) the staged gate keeps in the branch store, written and read in `packages/cli/src/traceability/projection-cache.ts` and `temp-kb.ts`.