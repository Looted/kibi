---
title: Pi gets the project's own Kibi MCP server only in a trusted project
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The Pi extension must register the project's own kibi-mcp with Pi only in a project that Pi trusts.
rationale: The server is code installed in the project, so Pi's project trust governs whether it may start.
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:57.370Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 38ff699836018f2d48c5f82249409bddb68eccbf12e4ce7859a810dc488d9fd8
semantic_inventory:
  - claim_key: CLAIM-7828F545B6E3426A
    claim_text: The Pi extension must register the project's own kibi-mcp with Pi only in a project that Pi trusts
    role: normative
    status: modeled
    span:
      start: 0
      end: 98
    subjects:
      - kibi.pi.mcp
logic_claims:
  - CLAIM-7828F545B6E3426A
id: REQ-pi-mcp-server
type: req
approved_by: maintainer
---
The Pi extension must register the project's own kibi-mcp with Pi only in a project that Pi trusts.

## Context

The server is code installed in the project, so Pi's project trust governs whether it may start. Pi support was asked for by the maintainer.

## Source

> Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
