---
title: The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json.
status: active
fact_kind: property_value
subject_key: kibi.agent_core.mcp_launch_plan
property_key: launch_plans_outside_the_project_installation_or_opt_in
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-4F42D994CD1A0482
claim_text: The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json.
text_ref: REQ-shared-mcp-launch-plan-run-kibi
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:46.889Z'
id: FACT-mcp-launch-plans-outside-project
type: fact
---
Counts launch plans that start anything but the project's installed `kibi-mcp` bin with the running Node executable, or that exist for a workspace without `.kb/manifest.json`; zero means a host starts only the project's own server.