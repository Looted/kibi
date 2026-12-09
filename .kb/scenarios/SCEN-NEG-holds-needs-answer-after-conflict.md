---
title: 'Holds after a conflict without the person''s reply to a question naming the commit: rejected'
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:06:04.399Z'
id: SCEN-NEG-holds-needs-answer-after-conflict
type: scenario
---
Given a firm requirement that is not in doubt and a file whose last commit came before the requirement was recorded with no later commit changing it, a holds review with no conflictQuestion, a conflictQuestion that does not name that commit, an empty requestQuote, or a requestQuote that is the question or part of it, is rejected and records nothing. The rejection tells the agent to ask the person, naming the commit and what it does, and to record holds only with their answer. Where a later commit changed the file, or Git has no history for it, holds is unchanged. packages/cli/tests/public-mutation/operations/firm-edit-review-history.test.ts exercises it.