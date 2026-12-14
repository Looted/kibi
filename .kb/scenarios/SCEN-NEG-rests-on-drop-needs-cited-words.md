---
title: A superseding write drops what the old requirement rested on without the person's words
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
Given REQ-seat-cap resting on 'Only one warehouse ships orders for now', when an agent upserts REQ-seat-cap-60 superseding it with rests_on [] (or a partial list that leaves the stopgap out, or a stopgap sentence of the old reason) and an origin.ref that does not quote the person saying it no longer holds, then Kibi refuses that outcome: kb_upsert stores the write with the item kept in rests_on, and its warning and nextActions name each item kept. A dry run shows the same list. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.