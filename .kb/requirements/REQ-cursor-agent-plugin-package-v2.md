---
title: The kibi-cursor package must publish its agent-plugin directory alongside its .cursor-plugin manifest directory
status: open
firmness: firm
priority: must
origin:
  kind: human
  ref: 'Maintainer approval, 2026-12-25, of the proposal to move Kibi''s portable plugin to Agent Plugins 1.1 with hooks: "Yes, please do." Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:19.288Z'
tags: []
rationale: 'The maintainer approved moving the portable plugin to Agent Plugins 1.1 with hooks: version 1.0.0 had no portable hooks, so clients without their own Kibi plugin got skills and MCP but no requirement context. The Agent Plugins 1.0.0 standard defines a root plugin.json and an mcp.json, each with its own JSON schema. These claims pin the layout and fields of the artifact kibi-cursor publishes, so each one is proved by reading the artifact files. The field lists are the fields the two schemas define.'
semantic_text: The kibi-cursor package must publish its agent-plugin directory alongside its .cursor-plugin manifest directory. The root plugin.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 plugin schema. The root plugin.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema, name, version, description, author, homepage, repository, license, keywords and extensions fields. The kibi-cursor portable Agent Plugin artifact must package the kibi-bootstrap, kibi-commit-review, kibi-decisions, kibi-freshness, kibi-provable-code, kibi-traceability and kibi-usage skills, and no others under its skills directory. The mcp.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 MCP schema. The mcp.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema and mcpServers fields. The hooks.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 hooks schema. The hooks.json of the kibi-cursor portable Agent Plugin artifact must register exactly the SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop events.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 432aaf9ba82e730ce831f655c8045950956b6a5ac5bd7dcd1fcf0696f3be5ce0
semantic_inventory:
  - claim_key: CLAIM-E598B71811986145
    claim_text: The kibi-cursor package must publish its agent-plugin directory alongside its .cursor-plugin manifest directory
    role: normative
    status: modeled
    span:
      start: 0
      end: 111
  - claim_key: CLAIM-0079FE9D7A962483
    claim_text: The root plugin.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 plugin schema
    role: normative
    status: modeled
    span:
      start: 113
      end: 234
  - claim_key: CLAIM-C7B0F78EAB07CB58
    claim_text: The root plugin.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema, name, version, description, author, homepage, repository, license, keywords and extensions fields
    role: normative
    status: modeled
    span:
      start: 236
      end: 431
  - claim_key: CLAIM-8AE72DEF7EF73CAE
    claim_text: The kibi-cursor portable Agent Plugin artifact must package the kibi-bootstrap, kibi-commit-review, kibi-decisions, kibi-freshness, kibi-provable-code, kibi-traceability and kibi-usage skills, and no others under its skills directory
    role: normative
    status: modeled
    span:
      start: 433
      end: 666
  - claim_key: CLAIM-C11A3CC44BD76748
    claim_text: The mcp.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 MCP schema
    role: normative
    status: modeled
    span:
      start: 668
      end: 778
  - claim_key: CLAIM-55DF8815B6C4466A
    claim_text: The mcp.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema and mcpServers fields
    role: normative
    status: modeled
    span:
      start: 780
      end: 890
  - claim_key: CLAIM-6A895D321D253EFB
    claim_text: The hooks.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 hooks schema
    role: normative
    status: modeled
    span:
      start: 892
      end: 1006
  - claim_key: CLAIM-85FAC420FAF88C84
    claim_text: The hooks.json of the kibi-cursor portable Agent Plugin artifact must register exactly the SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop events
    role: normative
    status: modeled
    span:
      start: 1008
      end: 1170
logic_claims:
  - CLAIM-E598B71811986145
  - CLAIM-0079FE9D7A962483
  - CLAIM-C7B0F78EAB07CB58
  - CLAIM-8AE72DEF7EF73CAE
  - CLAIM-C11A3CC44BD76748
  - CLAIM-55DF8815B6C4466A
  - CLAIM-6A895D321D253EFB
  - CLAIM-85FAC420FAF88C84
id: REQ-cursor-agent-plugin-package-v2
type: req
approved_by: maintainer
---
The kibi-cursor package must publish its agent-plugin directory alongside its .cursor-plugin manifest directory. The root plugin.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 plugin schema. The root plugin.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema, name, version, description, author, homepage, repository, license, keywords and extensions fields. The kibi-cursor portable Agent Plugin artifact must package the kibi-bootstrap, kibi-commit-review, kibi-decisions, kibi-freshness, kibi-provable-code, kibi-traceability and kibi-usage skills, and no others under its skills directory. The mcp.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 MCP schema. The mcp.json of the kibi-cursor portable Agent Plugin artifact must use only the $schema and mcpServers fields. The hooks.json of the kibi-cursor portable Agent Plugin artifact must declare the Agent Plugins 1.1.0 hooks schema. The hooks.json of the kibi-cursor portable Agent Plugin artifact must register exactly the SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop events.

## Why this changed

The maintainer approved moving the portable plugin to Agent Plugins 1.1 with hooks: version 1.0.0 had no portable hooks, so clients without their own Kibi plugin got skills and MCP but no requirement context. The Agent Plugins 1.0.0 standard defines a root plugin.json and an mcp.json, each with its own JSON schema. These claims pin the layout and fields of the artifact kibi-cursor publishes, so each one is proved by reading the artifact files. The field lists are the fields the two schemas define.

## Context

The maintainer approved moving the portable plugin to Agent Plugins 1.1 with hooks: version 1.0.0 had no portable hooks, so clients without their own Kibi plugin got skills and MCP but no requirement context. The Agent Plugins 1.0.0 standard defines a root plugin.json and an mcp.json, each with its own JSON schema. These claims pin the layout and fields of the artifact kibi-cursor publishes, so each one is proved by reading the artifact files. The field lists are the fields the two schemas define.

## Source

> Maintainer approval, 2026-12-25, of the proposal to move Kibi's portable plugin to Agent Plugins 1.1 with hooks: "Yes, please do." Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
