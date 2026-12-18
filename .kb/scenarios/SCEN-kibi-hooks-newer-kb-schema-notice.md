---
title: An agent hook gives the upgrade message for a newer knowledge base
status: active
expects: success
priority: must
tags:
  - migration
  - schema
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-18T12:54:00.441Z'
id: SCEN-kibi-hooks-newer-kb-schema-notice
type: scenario
---
Given a workspace whose manifest records a newer schema than this Kibi supports, when an agent session starts, then the hook gives the agent the upgrade message, a later prompt adds nothing, and the tool hooks build nothing from the knowledge base; when the session start did not run, the first prompt carries the message. documentation/tests/e2e/packed/kb-schema-newer-hook-notice.test.ts exercises it for the Claude hook runner, and each harness's kb-schema-refusal tests exercise the others.