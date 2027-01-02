---
title: A weak answer names the subject keys of its cards
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-31T20:19:13.115Z'
id: SCEN-search-weak-answer-names-subject-keys
type: scenario
---
Given a question in other words than the knowledge base uses, when kb_search answers weakly or with low confidence, then the answer's text and notes name the subject keys of the returned cards.
