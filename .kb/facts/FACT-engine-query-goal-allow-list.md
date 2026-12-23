---
title: The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable
status: active
tags:
  - strict-modeling
  - engine
  - security
claim_key: CLAIM-CB21DD991207341C
claim_text: The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable
text_ref: .kb/requirements/REQ-engine-daemon-refuse-goal-sent-query.md
fact_kind: property_value
subject_key: kibi.engine.protocol
property_key: unlisted_or_unbound_query_goal_refused
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.engine.protocol:unlisted_or_unbound_query_goal_refused:eq:true
origin:
  kind: agent
  recorded_at: '2026-12-22T21:36:41.704Z'
id: FACT-engine-query-goal-allow-list
type: fact
---
