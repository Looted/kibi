---
title: An edit does not rewrite a timestamp it leaves unchanged
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-24T07:57:16.613Z'
id: SCEN-NEG-yaml-upsert-untouched-timestamps
type: scenario
---
Given a fact whose front matter has a timestamp with an offset and one with no zone, when kibi upsert changes only its title, then neither timestamp is rewritten.