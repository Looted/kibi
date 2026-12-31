---
title: A weak answer without its cards' subject keys is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-31T20:19:14.735Z'
id: SCEN-NEG-search-weak-answer-without-subject-keys
type: scenario
---
Given a weak answer whose cards are filed under subject keys, when the answer omits them from its text or notes, then the test of this behaviour fails.
