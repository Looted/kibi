---
title: The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:59:49.101Z'
rationale: A Windows .cmd shim cannot be spawned without a shell, and a project that has not adopted Kibi must get no Kibi server.
semantic_text: The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: faa3eda7b612526c5170dead6267b8a0c88d70b613fa98883b3645658080a1ad
semantic_inventory:
  - claim_key: CLAIM-4F42D994CD1A0482
    claim_text: The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json
    role: normative
    status: modeled
    span:
      start: 0
      end: 183
    subjects:
      - kibi.agent_core.mcp_launch_plan
logic_claims:
  - CLAIM-4F42D994CD1A0482
id: REQ-shared-mcp-launch-plan-run-kibi
type: req
approved_by: maintainer
required_evidence: tested
---
The shared MCP launch plan must run the kibi-mcp bin of the project's own installation with the running Node executable, and must plan nothing in a workspace without .kb/manifest.json.

## Context

A Windows .cmd shim cannot be spawned without a shell, and a project that has not adopted Kibi must get no Kibi server.
