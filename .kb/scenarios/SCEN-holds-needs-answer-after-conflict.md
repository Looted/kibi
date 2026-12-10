---
title: Holds after a conflict carries the question that named the commit and the person's reply
status: active
expects: success
priority: should
tags:
  - firmness
  - check
origin:
  kind: agent
  recorded_at: '2026-12-09T22:06:03.155Z'
id: SCEN-holds-needs-answer-after-conflict
type: scenario
---
Given a firm requirement that is not in doubt, a contradiction of it recorded for a symbol, and a file whose last commit came before the requirement was recorded with no later commit changing it, when a holds review of that symbol carries a conflictQuestion naming that commit and a requestQuote that is neither that question nor part of it, then the review is accepted and the contradiction is confirmed, with the question stored beside the person's words. A question naming either the commit that last touched the symbol's lines or the one that last touched the file is accepted. packages/cli/tests/public-mutation/operations/firm-edit-review-history.test.ts exercises it.