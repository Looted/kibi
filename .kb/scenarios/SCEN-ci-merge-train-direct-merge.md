---
title: A lone up-to-date pull request lands without a train
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: SCEN-ci-merge-train-direct-merge
type: scenario
---
One boarded pull request has its required checks passed on a head that already contains the base tip, and no train checks are configured. The merge train merges it into the base with a merge commit through the merge API, pinned to that head, and opens no train branch or pull request. The assumptions: the base tip it read is still the tip just before the merge.