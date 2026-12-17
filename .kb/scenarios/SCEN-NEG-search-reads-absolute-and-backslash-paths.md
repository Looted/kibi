---
title: kb_search does not read an absolute or backslash path as the repository file
status: active
expects: rejection
tags:
  - negative-path
  - search
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:53.537Z'
id: SCEN-NEG-search-reads-absolute-and-backslash-paths
type: scenario
---
Given a question that names a file by absolute path or with backslashes, when kb_search finds none of the requirements the file implements, the test's assertion on the anchored results fails.