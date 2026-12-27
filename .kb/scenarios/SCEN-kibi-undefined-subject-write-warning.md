---
title: A claim on an undefined subject is written and warned about
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T08:07:55.519Z'
id: SCEN-kibi-undefined-subject-write-warning
type: scenario
---
**Scenario: a claim on a subject nobody defined**

**GIVEN** a knowledge base with one defined subject
**WHEN** a `kibi upsert` writes a fact or a requirement link on a subject no active subject fact defines, or retires a subject a fact still uses
**THEN** the write succeeds and its result warns, naming the subject and the nearest defined ones or the facts left behind.