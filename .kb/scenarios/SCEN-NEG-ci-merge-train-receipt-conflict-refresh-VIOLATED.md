---
title: 'The merge train breaks: a receipt conflict ejects, or a content conflict is resolved for the author'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
id: SCEN-NEG-ci-merge-train-receipt-conflict-refresh-VIOLATED
type: scenario
---
A pull request is ejected although only proof receipts conflict, with the base branch or with an earlier train member, or one that conflicts in other content, such as a test entity both sides retitled, keeps its place or has the conflict resolved without its author.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.