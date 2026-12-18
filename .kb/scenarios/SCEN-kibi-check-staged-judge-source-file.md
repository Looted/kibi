---
title: kibi check --staged must judge a source file that a change replaces by a directory as the removal…
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T13:12:07.460Z'
id: SCEN-kibi-check-staged-judge-source-file
type: scenario
---
Given a tracked source file that a requirement owns and a staged change that removes it and adds files under a directory of the same path, when kibi check --staged runs, then it judges the file as removed, exactly as for a plain deletion.