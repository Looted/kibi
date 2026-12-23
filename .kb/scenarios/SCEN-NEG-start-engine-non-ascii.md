---
title: A value REQ-kibi-start-swi-prolog-engine-workspace forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-20T01:34:25.146Z'
id: SCEN-NEG-start-engine-non-ascii
type: scenario
---
Given the same workspace and locale, an engine started without a UTF-8 locale is not accepted: it is the failure 'Prolog initialisation failed' that the integration test pins as the pre-fix behaviour.
