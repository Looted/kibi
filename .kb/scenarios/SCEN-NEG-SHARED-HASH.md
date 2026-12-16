---
title: A receipt the gate asks for that the review refuses, or an edit the gate skips that the review asks for, is a failure
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:06:41.813Z'
id: SCEN-NEG-SHARED-HASH
type: scenario
---
Given a staged edit of firm code that the gate asks a keeps receipt for, when kb_review_firm_edit is given the input the finding carries, then the review accepts it; a plain line comment edit is asked for by neither. packages/cli/tests/consumer/firm-edit-comment-only.test.ts exercises both.