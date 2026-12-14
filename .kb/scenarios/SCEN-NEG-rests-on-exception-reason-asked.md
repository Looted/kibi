---
title: A code fact in rests_on does not stand in for the person's reason for an exception
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T09:17:48.378Z'
id: SCEN-NEG-rests-on-exception-reason-asked
type: scenario
---
Given a requirement that leaves the existing warehouse bins untouched and a rests_on that holds only "A bin past its scan date is treated as if it does not exist", which the person never said, when it is written with kb_upsert, then Kibi refuses to treat the exception as footed: the result still carries the required next action for the person's reason; a write that sets neither statement nor rests_on, or a requirement the agent chose itself, is not asked.
