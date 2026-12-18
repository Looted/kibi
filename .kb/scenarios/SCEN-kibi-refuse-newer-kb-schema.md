---
title: Kibi refuses a knowledge base written by a newer Kibi and says to upgrade
status: active
expects: success
priority: must
tags:
  - migration
  - schema
origin:
  kind: agent
  recorded_at: '2026-12-18T12:38:50.367Z'
id: SCEN-kibi-refuse-newer-kb-schema
type: scenario
---
Given a knowledge base whose manifest records a newer schema than this Kibi supports, when any command, MCP tool or agent hook runs on it, then it refuses with one message that says to upgrade Kibi, and .kb is left unchanged. documentation/tests/e2e/packed/kb-schema-newer-refused.test.ts exercises it.