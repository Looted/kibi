---
title: A text-only MCP host reads the corrected call in the error text
status: open
semantic_text: On an MCP host that reads only text, the error text of a refused call must carry the corrected call unless its retry is lossy.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d6ccc0e505c9f0315085eb5f1218ad4d46928d43e0ea521fcf9a135da527ebdd
semantic_inventory:
  - claim_key: CLAIM-5564B7BEC6D22A1A
    claim_text: On an MCP host that reads only text, the error text of a refused call must carry the corrected call unless its retry is lossy
    role: exception
    status: modeled
    span:
      start: 0
      end: 125
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-5564B7BEC6D22A1A
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "On an MCP host that reads only text, the error text of a refused call must carry the corrected call unless its retry is lossy."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:44:50.196Z'
id: REQ-mcp-text-host-retry-line
type: req
required_evidence: tested
---
On an MCP host that reads only text, the error text of a refused call must carry the corrected call unless its retry is lossy.

## Context

Recorded from refusalRetryText in packages/mcp/src/server/tools.ts. A host that reads structuredContent gets no extra line, a call already printed in the text is not repeated, and a call holding a placeholder is labelled as one to fill in first. Reason not stated.