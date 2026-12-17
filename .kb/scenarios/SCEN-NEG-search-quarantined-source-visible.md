---
title: kb_search drops a quarantined requirement or advises a sync that cannot lift the quarantine
status: active
expects: rejection
tags:
  - negative-path
  - search
  - quarantine
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:28.930Z'
id: SCEN-NEG-search-quarantined-source-visible
type: scenario
---
Given a requirement whose source file is quarantined, when kb_search leaves it out of the results or tells the person to run kibi sync, the test's assertions on the results and notes fail.