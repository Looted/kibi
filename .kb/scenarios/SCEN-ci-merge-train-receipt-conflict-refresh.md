---
title: A pull request that conflicts only in proof receipts is brought up to date and re-proved
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
id: SCEN-ci-merge-train-receipt-conflict-refresh
type: scenario
---
Develop and a boarded pull request both re-proved the same test. The merge train merges develop into the pull request's branch with develop's receipts, checks the merge, pushes it, dispatches the re-prove workflow, comments, and leaves the train label on. A pull request whose only conflict is in the receipts of an earlier train member waits for the next train; one that also clashes with that member in other content is ejected.