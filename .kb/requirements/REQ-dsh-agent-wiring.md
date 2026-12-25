---
title: The dsh plugin gives each agent of a Kibi workspace the brief, the MCP server and the skills
status: open
priority: must
required_evidence: tested
semantic_text: In a knowledge base that the installed Kibi can read the dsh plugin must give each agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills.
rationale: AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:36:47.810Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: db449414ab5b8e1c700c9a4a9d506ecd53f8011468f7315b7d30480f278a5460
semantic_inventory:
  - claim_key: CLAIM-29F23E68BE5E4E0C
    claim_text: In a knowledge base that the installed Kibi can read the dsh plugin must give each agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills
    role: normative
    status: modeled
    span:
      start: 0
      end: 192
logic_claims:
  - CLAIM-29F23E68BE5E4E0C
id: REQ-dsh-agent-wiring
type: req
---
In a knowledge base that the installed Kibi can read the dsh plugin must give each agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills.

## Why

AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.

## Source

> Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent's.
