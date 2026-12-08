---
title: A superseding requirement keeps what the old one rested on
status: active
expects: success
priority: should
tags:
  - supersession
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-08T17:21:16.485Z'
id: SCEN-rests-on-carried-on-supersede
type: scenario
---
Given REQ-invite-cap, which rests on 'Nobody is in more than one organization for now', when an agent upserts REQ-invite-cap-25 superseding it without rests_on, then REQ-invite-cap-25 is stored resting on that assumption and the write says it was kept. When REQ-invite-cap-30 then supersedes REQ-invite-cap-25 with its own rests_on that leaves the assumption out, the write is stored as sent and warns, naming the assumption it left out. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.