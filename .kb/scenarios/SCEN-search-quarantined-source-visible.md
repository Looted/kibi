---
title: kb_search keeps a requirement whose source is quarantined and names the file and its remedy
status: active
expects: success
tags:
  - search
  - quarantine
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:27.731Z'
id: SCEN-search-quarantined-source-visible
type: scenario
---
Given a requirement whose source file has invalid front matter and is quarantined, when the person runs kb_search for it, the requirement stays in the results, a note names the file and the fix sync printed for it, and the search does not advise kibi sync.