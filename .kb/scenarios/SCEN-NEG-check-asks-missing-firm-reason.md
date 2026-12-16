---
title: kb_check of firm code with a recorded reason or a recorded 'none given' note warns of nothing
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:36:04.843Z'
id: SCEN-NEG-check-asks-missing-firm-reason
type: scenario
---
Given a firm requirement with a recorded reason, or whose Context says Reason not stated because the person gave none, when kb_check covers an edit of its code, then it adds no warning about a missing reason; a requirement that is not firm or not current is never warned about, and a warning never refuses the commit.
