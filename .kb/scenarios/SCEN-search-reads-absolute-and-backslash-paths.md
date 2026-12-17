---
title: kb_search reads a file named by absolute path or with backslashes as the same repository-relative file
status: active
expects: success
tags:
  - search
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:52.533Z'
id: SCEN-search-reads-absolute-and-backslash-paths
type: scenario
---
Given a question that names a source file by its absolute path or with backslash separators, when kb_search runs, it anchors on the same repository-relative file as a question naming it by relative path.