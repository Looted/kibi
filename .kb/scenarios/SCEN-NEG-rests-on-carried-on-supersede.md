---
title: A superseding write drops what the old requirement rested on
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:01.371Z'
id: SCEN-NEG-rests-on-carried-on-supersede
type: scenario
---
Given REQ-invite-cap resting on 'Nobody is in more than one organization for now', when a superseding write would store REQ-invite-cap-25 without that assumption, or REQ-invite-cap-30 leaves it out of its own rests_on silently, then Kibi refuses that outcome: the assumption is kept, or the write warns and names it. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.