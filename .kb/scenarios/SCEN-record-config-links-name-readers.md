---
title: A requirement linked only to configuration names the functions that read it
status: active
expects: success
priority: should
tags:
  - capture
  - symbols
origin:
  kind: agent
  recorded_at: '2026-12-09T22:46:07.882Z'
id: SCEN-record-config-links-name-readers
type: scenario
---
Given a requirement linked only to a configuration object whose property is read in a service function, when kb_record or kb_upsert writes it, then the result lists that function with its file and asks in nextActions that the one applying the rule be linked too. packages/cli/tests/operations-mutation/mutation/config-links.test.ts and packages/agent-core/tests/config-settings.test.ts exercise it.
