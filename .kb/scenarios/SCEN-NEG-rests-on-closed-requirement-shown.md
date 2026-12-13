---
title: What a closed predecessor still rested on is left out of the replacing requirement's results
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T08:38:32.932Z'
id: SCEN-NEG-rests-on-closed-requirement-shown
type: scenario
---
Given REQ-bay-new supersedes the closed REQ-bay-old and holds only one of the two things REQ-bay-old rested on, when kb_query, kb_search or a read hook would show REQ-bay-new without the other item, then Kibi refuses that outcome and names REQ-bay-old (closed) with the item; a predecessor that is not closed, or a requirement that is itself replaced, shows nothing of the kind.