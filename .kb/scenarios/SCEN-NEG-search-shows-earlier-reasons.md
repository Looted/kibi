---
title: A result shows a replacing requirement without the reasons it replaced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:29.018Z'
id: SCEN-NEG-search-shows-earlier-reasons
type: scenario
---
Given a requirement that supersedes another with a recorded reason, when kb_search or kb_query shows the replacing requirement without the earlier reason, or without saying reason not recorded, Kibi refuses that result.
