---
title: A retired, non-firm or already shown requirement of an importer is not shown again
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T17:53:53.458Z'
id: SCEN-NEG-hook-downstream-firm-rows
type: scenario
---
Given an importing module whose requirement is retired or not firm, a requirement a read row or an earlier edit note already named this session, or a row that does not fit the event's cap or the character limit, when the hook builds its rows or note, then it shows nothing for that requirement. packages/agent-core/tests/downstream-consumers.test.ts exercises it.