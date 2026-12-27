---
title: Kibi refuses a write because a claim names a subject nobody defined
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T08:22:25.998Z'
id: SCEN-NEG-kibi-undefined-subject-write-warning
type: scenario
---
Given a knowledge base where a subject key has no active subject fact, when a kibi upsert writes a claim on it, then Kibi must not refuse the write: it succeeds with a warning.