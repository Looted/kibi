---
title: An answer over the output bound ends the session instead of being cut
status: active
expects: error
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-19T20:01:16.717Z'
id: SCEN-NEG-prolog-framed-query-protocol
type: scenario
---
This is the failure side of the framed protocol: an answer larger than the output bound must not reach the caller truncated. The Prolog process tests send a query whose answer exceeds the bound and check that the session ends with the output-overflow error.