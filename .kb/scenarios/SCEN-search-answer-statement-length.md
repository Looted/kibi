---
title: A governing statement of up to 1,200 characters reaches the search answer whole, a longer one cut with a marker
status: active
priority: must
expects: success
tags:
  - search
  - answer
origin:
  kind: agent
  recorded_at: '2026-12-16T11:16:39.222Z'
id: SCEN-search-answer-statement-length
type: scenario
---
A governing requirement whose statement is 1,000 characters long reaches the answer whole, with no marker and without marking the answer truncated. One whose statement is 1,500 characters reaches it cut to 1,200 characters ending in an ellipsis, with a marker naming the exact kb_query call that shows it whole (with includeBody when the statement derives from the body), and the answer is marked truncated. Look-alike, superseded and related rows keep their own limits. packages/cli/tests/search-answer.test.ts exercises it.