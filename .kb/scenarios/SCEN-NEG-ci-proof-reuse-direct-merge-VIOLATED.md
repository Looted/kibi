---
title: A develop push with other files than the pull request runs the full proof
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: SCEN-NEG-ci-proof-reuse-direct-merge-VIOLATED
type: scenario
---
The develop commit is not a merge of a pull request head, the head has no unique successful pull request proof run, the run or its attestation names another head, branch or run, or the attested tree or snapshot differs from the pushed commit's. The push does not reuse the proof and runs the full proof.