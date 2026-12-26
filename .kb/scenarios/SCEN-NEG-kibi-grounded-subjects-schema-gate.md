---
title: An upgrade of Kibi alone turns an older knowledge base red
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T09:07:19.005Z'
id: SCEN-NEG-kibi-grounded-subjects-schema-gate
type: scenario
---
Given a knowledge base older than schema 24 with such a claim, when kibi check runs, then Kibi must not report it under claim-subject-undefined.