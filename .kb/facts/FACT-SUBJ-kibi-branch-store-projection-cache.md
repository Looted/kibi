---
title: The per-user projection cache of the staged gate, kept outside the branch store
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
The projection cache (`projection-cache.json` and `projection-cache.snapshot`) the staged gate keeps for one branch store under `$XDG_CACHE_HOME/kibi/projection/<id>` (else `~/.cache/kibi/projection/<id>`), written and read in `packages/cli/src/traceability/projection-cache.ts` and `temp-kb.ts`. The subject key keeps the name of the branch store whose projection it holds.