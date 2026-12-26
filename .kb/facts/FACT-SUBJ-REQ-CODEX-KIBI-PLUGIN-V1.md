---
title: 'Codex Kibi Plugin v1: Optional MCP adapter package'
status: active
tags:
  - strict-lane
fact_kind: subject
subject_key: kibi.codex.kibi_plugin
canonical_key: req.req_codex_kibi_plugin_v1
id: FACT-SUBJ-REQ-CODEX-KIBI-PLUGIN-V1
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
The kibi-codex package: an optional adapter that registers the project-local kibi-mcp with Codex and ships its manifest, skills and hooks. Its hooks deny a tool call only to hold the first edit of firm code once per requirement per session, and never write to .kb; it does not change core Kibi.
