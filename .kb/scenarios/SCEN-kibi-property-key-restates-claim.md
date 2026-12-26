---
title: A grounded property key that restates a claim is reported as advice
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T08:08:03.695Z'
id: SCEN-kibi-property-key-restates-claim
type: scenario
---
**Scenario: a seven-word property key**

**GIVEN** a fact whose property key has seven or more words
**WHEN** a current requirement grounds a claim on it and `kibi check` runs
**THEN** the check reports a non-blocking `property-key-restates-claim` diagnostic and succeeds.