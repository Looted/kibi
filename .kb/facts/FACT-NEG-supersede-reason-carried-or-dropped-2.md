---
title: A replacement that neither carries nor drops the earlier reason is accepted
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: superseded_reason_unaddressed_write_accepted_2
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:38:10.145Z'
id: FACT-NEG-supersede-reason-carried-or-dropped-2
type: fact
---
A superseding write whose reason omits the earlier reason and cites no dropping words is accepted by kb_upsert or kb_record.
