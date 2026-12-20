---
title: A retired, non-firm, unrelated or already shown requirement of an importer is not shown
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-12T10:21:00.000Z'
id: SCEN-NEG-hook-downstream-firm-rows
type: scenario
---
Given an importing module whose requirement is retired or not firm, shares no meaningful word with the code in view while that code has words, was already named this session by a read row or an earlier edit note, shares only a word that more than half (for example three quarters) of the module's firm rules share while another rule shares a rarer one, or does not fit the event's cap or the character limit, when the hook builds its rows or note, then it shows nothing for that requirement, even when row slots are free. packages/agent-core/tests/downstream-consumers.test.ts exercises it.