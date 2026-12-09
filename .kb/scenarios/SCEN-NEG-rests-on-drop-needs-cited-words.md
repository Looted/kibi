---
title: Dropping what a superseded requirement rested on without cited words is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T12:02:46.826Z'
id: SCEN-NEG-rests-on-drop-needs-cited-words
type: scenario
---
Given REQ-seat-cap resting on 'Only one warehouse ships orders for now', when an agent upserts REQ-seat-cap-60 superseding it with rests_on [] (or a partial list that leaves the stopgap out, or a stopgap sentence of the old reason) and no origin.ref, or the origin.ref it already had, then kb_upsert refuses the write, quotes each item left out, says to keep it in rests_on or cite the person's words in origin.ref, and stores nothing. A dry run reports the same refusal as invalid. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.
