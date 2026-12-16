---
title: A long governing statement reaches the answer cut with only an ellipsis
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T11:16:40.771Z'
id: SCEN-NEG-search-answer-statement-clipped-silently
type: scenario
---
A governing requirement's statement of 400 characters is cut at 300 characters with an ellipsis and no marker, so the agent cannot tell that the clause that matters was lost or how to read it whole. The answer refuses this: a statement over 1,200 characters is cut with a marker naming the kb_query call that shows it whole, and a statement of up to 1,200 characters is not cut.