---
title: A recorded symbol in the question gives the search no file
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T14:24:45.978Z'
id: SCEN-NEG-kb-search-anchors-NO-FILE-FROM-NAMED-CODE
type: scenario
---
Given a question that names a recorded symbol that lives in one file and passes no sourceLocations, when kb_search runs, then it searches with no file and the answer misses the requirements linked to that file, so the agent has to pass the file again.

packages/cli/tests/public/operations/discovery-search-anchors.test.ts rejects it.