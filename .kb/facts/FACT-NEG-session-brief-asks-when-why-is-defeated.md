---
title: A brief that calls every added field or exception a conflict is rejected
status: active
fact_kind: property_value
subject_key: kibi.session_brief
property_key: brief_asks_only_when_why_defeated
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T07:32:00.000Z'
id: FACT-NEG-session-brief-asks-when-why-is-defeated
type: fact
---
An agent reads a session brief that tells it to ask whenever a request adds a field or an exception to a recorded rule, so it stops on requests that keep the rule's reason and asks the person to settle what the person never said.