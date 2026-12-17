---
title: Recording the reason from why overwrites the Why this changed section
status: active
expects: rejection
tags:
  - negative-path
  - upsert
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T01:57:16.126Z'
id: SCEN-NEG-why-section-kept-as-written
type: scenario
---
Given a requirement document with a Why this changed section, when recording the reason from why replaces its text, the test's assertion on the section's bytes fails.