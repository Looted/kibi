---
title: An allow-listed method is answered and no J frame text runs as a goal
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:02:09.072Z'
value_int: 0
claim_text: The Prolog query server must run a J frame only as a method on the RPC allow-list and never as a Prolog goal
fact_kind: property_value
subject_key: kibi.prolog.rpc
property_key: goal_strings_run_from_j_frames
operator: eq
value_type: int
claim_key: CLAIM-B6E2475FB59AF4B6
id: FACT-prolog-typed-rpc-allow-list
type: fact
---
Given a running query server, when a J frame names a method on the allow-list, then the method is answered, and no text of any J frame is run as a Prolog goal.