---
title: The framed query protocol between the CLI and the Prolog process.
status: active
fact_kind: subject
subject_key: kibi.engine.framed_query_protocol
canonical_key: req.engine_framed_query_protocol
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-20T10:48:18.274Z'
id: FACT-SUBJ-ENGINE-FRAMED-QUERY-PROTOCOL
type: fact
---
The wire format on the Prolog child's standard input and output: a query frame names a connection, an id and a goal, and each answer frame carries a status and length-prefixed segments. It is not the engine socket protocol between the CLI and the engine daemon (kibi.engine protocol), and it is not the SWI-Prolog Machine Query Interface, though it borrows its length-prefixed framing and one-thread-per-connection model.

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.