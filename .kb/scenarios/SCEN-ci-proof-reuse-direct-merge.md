---
title: Landing a proven pull request directly does not prove develop again
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: SCEN-ci-proof-reuse-direct-merge
type: scenario
---
A pull request's own proof run passes on its head and attests the tree and snapshot it proved. The merge train merges it directly into develop as a merge commit whose parents are the previous tip and that head. The develop push finds the pull request's unique successful proof run, whose attested tree and snapshot equal the pushed commit's, so it skips the proof and publishes and attests the pull request's report.