---
title: A symbol that lives in several files is resolved to none
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-11T14:24:44.968Z'
id: SCEN-kb-search-anchors-ambiguous-symbol
type: scenario
---
Given a question that names a recorded symbol that lives in several files and names none of those files, when kb_search runs, then it chooses no file, reports the name and its files in queryAnalysis.ambiguousSymbols, and a weak result names a kb_search with those files as sourceLocations. When the question also names one of the files, that file is the anchor.

packages/cli/tests/public/operations/discovery-search-anchors.test.ts exercises it.