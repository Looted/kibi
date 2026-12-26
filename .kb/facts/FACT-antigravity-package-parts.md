---
claim_key: CLAIM-35D0A196585C24D0
claim_text: The kibi-antigravity package must ship its root plugin.json manifest, hooks.json lifecycle hooks configuration, mcp_config.json MCP server configuration, rules, skills, assets, dist build output, self-contained bin scripts, README.md, CHANGELOG.md, LICENSE and SECURITY.md, and no other files
fact_kind: property_value
operator: eq
origin:
  kind: agent
  recorded_at: '2026-11-22T05:11:37.391Z'
property_key: shipped_parts
status: active
subject_key: kibi.antigravity.kibi_plugin
text_ref: REQ-antigravity-plugin-package
title: The kibi-antigravity package ships exactly its plugin parts
value_set:
  - plugin.json
  - hooks.json
  - mcp_config.json
  - rules
  - skills
  - assets
  - dist
  - bin
  - README.md
  - CHANGELOG.md
  - LICENSE
  - SECURITY.md
value_type: set
id: FACT-antigravity-package-parts
type: fact
---
