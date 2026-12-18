---
title: kibi check --staged must judge a source file that a change replaces by a directory as the removal…
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T13:12:08.364Z'
id: SCEN-NEG-kibi-check-staged-judge-source-file
type: scenario
---
Given a staged change that replaces a source file by a directory, when kibi check --staged runs, then it does not fail with Source analysis failed.