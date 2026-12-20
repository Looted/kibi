---
title: Queries on several connections are answered with one frame each
status: active
priority: should
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-19T20:01:08.166Z'
id: SCEN-prolog-framed-query-protocol
type: scenario
---
Given a Prolog process started with the query server
When queries, including ones with CR LF, multi-byte text and large answers, are sent on different connections
Then each gets one frame naming its id, with its status in the header and its diagnostics and bindings in the segments.