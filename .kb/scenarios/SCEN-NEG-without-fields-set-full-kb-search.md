---
expects: rejection
status: active
tags:
  - search
  - answer
  - progressive-disclosure
title: Summary kb_search retaining redundant or default fields is rejected
origin:
  kind: agent
  recorded_at: '2026-12-05T11:58:54.353Z'
id: SCEN-NEG-without-fields-set-full-kb-search
type: scenario
---
A summary `kb_search` result that still emits empty lists, default booleans, redundant `line` or `title` copies, static `answer.note` boilerplate, or trailing MCP text summaries violates the compact summary contract and fails the tests.