---
title: The server instructions and kibi init's instructions section give kb_record's and a new requirement's kb_upsert input fields in one generated line each
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - mcp
  - agent-instructions
  - agent-writes
origin:
  kind: human
  ref: Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each, generated from the operation specs' input schemas so they cannot drift from them."
  approved_by: maintainer
  recorded_at: '2026-12-14T08:04:00.000Z'
semantic_text: The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each, generated from the operation specs' input schemas so they cannot drift from them.
semantic_clauses:
  - The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each
  - generated from the operation specs' input schemas so they cannot drift from them
rationale: An agent that sees tools by name only (a host that lists MCP tools by name, a CLI-only agent) had to load a skill, or fail a call, to learn the fields of the two writes it makes first. Reason as the change states it (.changeset/first-write-fields-in-instructions.md).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 00085afd978d0a07d594e2eaa0eca6c150f5fce42b1678dc78c9941614904fec
semantic_inventory:
  - claim_key: CLAIM-362F9E5A630D8701
    claim_text: The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each
    role: normative
    status: modeled
    span:
      start: 0
      end: 204
  - claim_key: CLAIM-ED49057C37EFC28A
    claim_text: generated from the operation specs' input schemas so they cannot drift from them
    role: normative
    status: modeled
    span:
      start: 206
      end: 286
logic_claims:
  - CLAIM-362F9E5A630D8701
  - CLAIM-ED49057C37EFC28A
id: REQ-first-write-fields-in-instructions
type: req
---
The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each, generated from the operation specs' input schemas so they cannot drift from them.

## Context

An agent that sees tools by name only (a host that lists MCP tools by name, a CLI-only agent) had to load a skill, or fail a call, to learn the fields of the two writes it makes first. Reason as the change states it (.changeset/first-write-fields-in-instructions.md).

## Source

> Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record and of a new requirement's kb_upsert in one line each, generated from the operation specs' input schemas so they cannot drift from them."
