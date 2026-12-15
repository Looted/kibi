---
title: A replacement that neither carries nor drops the earlier reason is accepted
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: superseded_reason_unaddressed_write_accepted
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:33:57.240Z'
id: FACT-NEG-supersede-reason-carried-or-dropped
type: fact
---
Given a superseding write whose reason omits the earlier requirement's reason and cites no words that drop it, when Kibi accepts it, then the earlier reason is lost; Kibi refuses that write with a retry that carries the earlier reason.
