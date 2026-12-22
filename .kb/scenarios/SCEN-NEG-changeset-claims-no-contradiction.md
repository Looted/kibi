---
title: 'The check fails: changeset claims no contradiction'
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:38:17.063Z'
id: SCEN-NEG-changeset-claims-no-contradiction
type: scenario
---
Given one pending changeset that says an error code or a pair of named things is refused and another that says it is accepted, or one that says an input is needed and another that says it is no longer needed, when the check runs, it exits 1 and names both changesets and the subject.
