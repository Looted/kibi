---
title: The staged gate warning about a weakened test
status: active
fact_kind: subject
subject_key: kibi.staged_weakening_warning
origin:
  kind: agent
  recorded_at: '2026-12-17T17:43:38.415Z'
id: FACT-kibi-staged-weakening-warning-subject
type: fact
---
The warning kibi check --staged (the pre-commit hook) prints when a test of a firm requirement lost or loosened a check in the commit that also changes the code it covers. It is advice: it never blocks, never writes a receipt or a requirement status, and is the cheap, always-on part of the replay-base report.