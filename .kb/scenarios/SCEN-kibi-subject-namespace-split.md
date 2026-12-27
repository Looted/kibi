---
title: One area written under two forms is reported as advice
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T08:07:59.909Z'
id: SCEN-kibi-subject-namespace-split
type: scenario
---
**Scenario: one area, two forms**

**GIVEN** a knowledge base whose subjects mostly start with one prefix, with an area under that prefix
**WHEN** a subject of the same area is written without the prefix and `kibi check` runs
**THEN** the write warns and the check reports a non-blocking `subject-namespace-split` diagnostic and succeeds.