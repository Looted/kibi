---
title: The dsh plugin gives each agent of a Kibi workspace the brief, the MCP server and the skills
status: open
priority: must
required_evidence: tested
semantic_text: In a knowledge base that the installed Kibi can read the dsh plugin must give an agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills.
rationale: AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:05.200Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ce53e28d84f5321b06a995a644ac7765ed71cdac98f066153a79045ebf33e85a
semantic_inventory:
  - claim_key: CLAIM-FF28100A356B9924
    claim_text: In a knowledge base that the installed Kibi can read the dsh plugin must give an agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills
    role: normative
    status: modeled
    span:
      start: 0
      end: 190
logic_claims:
  - CLAIM-FF28100A356B9924
id: REQ-dsh-agent-wiring
type: req
approved_by: maintainer
---
In a knowledge base that the installed Kibi can read the dsh plugin must give an agent of that workspace the Kibi session brief, the project-local kibi-mcp server and the bundled Kibi skills.

## Why

AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.

## Source

> Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent's. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
