---
title: kb_upsert and kb_supersede keep a Why this changed section as written when they record the reason from why
status: active
expects: success
tags:
  - upsert
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T01:57:14.958Z'
id: SCEN-why-section-kept-as-written
type: scenario
---
Given a requirement document that already holds a Why this changed section, when kb_upsert or kb_supersede records the reason sent as why, the section stays as written.