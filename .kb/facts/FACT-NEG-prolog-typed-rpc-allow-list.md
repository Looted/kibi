---
title: A J frame naming an unlisted method is refused
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:02:22.158Z'
value_int: 1
tags:
  - negative-path
fact_kind: property_value
subject_key: kibi.prolog.rpc
property_key: goal_strings_run_from_j_frames
operator: eq
value_type: int
id: FACT-NEG-prolog-typed-rpc-allow-list
type: fact
---
Given a running query server, when a J frame names a method that is not on the allow-list, including one written as a Prolog goal, then the request is refused with unknown_method and the process stays usable.