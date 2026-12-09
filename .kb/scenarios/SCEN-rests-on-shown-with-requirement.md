---
title: Search and hooks show what a requirement rests on
status: active
expects: success
priority: should
tags:
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-08T17:21:19.991Z'
id: SCEN-rests-on-shown-with-requirement
type: scenario
---
Given REQ-invite-cap resting on 'Nobody is in more than one organization for now', when an agent searches for users in two organizations or reads the code that implements it, then the card, the answer's governing entry and the hook row name that assumption; a retired, closed or superseded requirement shows none. packages/agent-core/tests/retrieval.test.ts, packages/agent-core/tests/agent-core.test.ts and packages/cli/tests/search-answer-mutation.test.ts exercise it.