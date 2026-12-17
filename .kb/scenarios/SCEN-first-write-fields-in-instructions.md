---
title: 'REQ-first-write-fields-in-instructions: happy path'
status: active
expects: success
priority: must
tags:
  - mcp
  - agent-instructions
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:07.859Z'
id: SCEN-first-write-fields-in-instructions
type: scenario
---
Given the kb_record and kb_upsert operation specs, when the MCP server builds its instructions and kibi init writes the Kibi section of AGENTS.md, then each text carries one line for kb_record, one for a new requirement's kb_upsert and one for a kb_upsert relationship, and each line names the fields, the choices and the optional marks the spec's input schema has. input-shapes.test.ts, tool-profile.test.ts, server-start-exact.test.ts and agent-instructions-mutation.test.ts exercise it.