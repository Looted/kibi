---
title: An abstained search lists hint cards and asks nothing
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T11:23:40.403Z'
id: SCEN-search-abstention-hints
type: scenario
---
Given a question that shares no word with any decision and a first card that is a firm requirement, when kb_search lists cards by meaning, then it answers as abstained and asks the person nothing about them.