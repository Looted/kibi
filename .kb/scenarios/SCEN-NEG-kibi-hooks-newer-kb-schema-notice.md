---
title: An agent hook keeps building snippets from a newer knowledge base
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T12:54:01.681Z'
id: SCEN-NEG-kibi-hooks-newer-kb-schema-notice
type: scenario
---
Given a workspace whose manifest records a newer schema, when a hook would add snippets, signoff views or reminders built from the knowledge base, or would stay silent about the upgrade, then Kibi refuses that outcome: the hook gives the upgrade message once and writes nothing. documentation/tests/e2e/packed/kb-schema-newer-hook-notice.test.ts exercises it.