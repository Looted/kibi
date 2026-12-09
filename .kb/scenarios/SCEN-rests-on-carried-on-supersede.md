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
Given REQ-org-cap, whose recorded reason says 'Fine for now, since nobody on the pilot is in more than one org.' and which has no rests_on, and REQ-invite-cap, which rests on 'Only one warehouse ships orders for now', when an agent upserts a requirement superseding either without rests_on, then the new requirement is stored resting on that assumption or that reason sentence, and the write says which came from the reason. When the supersedes link is added by a later upsert of an already created requirement, the same is carried and merged with its current rests_on. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.
