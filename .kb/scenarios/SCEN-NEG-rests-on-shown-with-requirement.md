---
title: What a current requirement rests on is left out of search and hook rows
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:20.184Z'
id: SCEN-NEG-rests-on-shown-with-requirement
type: scenario
---
Given REQ-invite-cap resting on 'Nobody is in more than one organization for now', when the card, the answer's governing entry or the hook row would show it without that assumption, then Kibi refuses that outcome; a retired, closed or superseded requirement shows none. packages/agent-core/tests/retrieval.test.ts and packages/agent-core/tests/agent-core.test.ts exercise it.