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
Given a firm requirement with a recorded reason, or whose Context says Reason not stated because the person gave none (recorded after asking them, with their words cited as origin.ref or approval_ref), when kb_check covers an edit of its code, then it adds no warning about a missing reason; a requirement that is not firm or not current is never warned about, and a warning never refuses the commit.

A requirement imported with origin.kind import whose only reason is the Reason not stated placeholder, and that cites no person's words as approval_ref, was never asked: kb_check warns about it, as kb_review_firm_edit already asks, until the reason or the person's note that they gave none is recorded with their words.