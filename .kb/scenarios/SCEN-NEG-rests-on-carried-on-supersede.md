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
Given REQ-org-cap with a stopgap sentence in its recorded reason and no rests_on, when a superseding write would store REQ-org-cap-5 without that sentence and without rests_on, then Kibi refuses that outcome: the sentence is carried into rests_on and the write says it came from the reason. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.
