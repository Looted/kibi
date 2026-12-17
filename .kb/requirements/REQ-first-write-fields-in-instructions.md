---
title: The server instructions and kibi init's instructions section give kb_record's, a new requirement's kb_upsert and a kb_upsert relationship's input fields in one generated line each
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
  ref: Owner's approval on 2026-12-14 of the statement "The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each, generated from the operation specs' input schemas so they cannot drift from them.", amending the one approved at 08:04Z with the line for a kb_upsert relationship, with the title reworded to match.
  approved_by: maintainer
  recorded_at: '2026-12-14T14:57:53.000Z'
semantic_text: The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each, generated from the operation specs' input schemas so they cannot drift from them.
semantic_clauses:
  - The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each
  - generated from the operation specs' input schemas so they cannot drift from them
rationale: An agent that sees tools by name only (a host that lists MCP tools by name, a CLI-only agent) had to load a skill, or fail a call, to learn the fields of the writes it makes first; an agent that wrote a relationship in the shape of the .kb manifests was refused because kb_upsert takes {from, to, type}, which no instruction said. Reason as the change states it (.changeset/first-write-fields-in-instructions.md, .changeset/first-write-relationship-line.md).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1a63e784b99bdd8f97ba65d2df8996a8d56d415bce6c316686c665b79a3d41ee
semantic_inventory:
  - claim_key: CLAIM-F8570E30807EC391
    claim_text: The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each
    role: normative
    status: modeled
    span:
      start: 0
      end: 233
  - claim_key: CLAIM-ED49057C37EFC28A
    claim_text: generated from the operation specs' input schemas so they cannot drift from them
    role: normative
    status: modeled
    span:
      start: 235
      end: 315
logic_claims:
  - CLAIM-F8570E30807EC391
  - CLAIM-ED49057C37EFC28A
id: REQ-first-write-fields-in-instructions
type: req
---
The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each, generated from the operation specs' input schemas so they cannot drift from them.

## Context

An agent that sees tools by name only (a host that lists MCP tools by name, a CLI-only agent) had to load a skill, or fail a call, to learn the fields of the writes it makes first; an agent that wrote a relationship in the shape of the .kb manifests was refused because kb_upsert takes {from, to, type}, which no instruction said. Reason as the change states it (.changeset/first-write-fields-in-instructions.md, .changeset/first-write-relationship-line.md).

## Source

> Owner's approval on 2026-12-14 of the statement "The MCP server's instructions and the Kibi-managed section `kibi init` writes into the agent-instructions file must give the input fields of kb_record, of a new requirement's kb_upsert and of a kb_upsert relationship in one line each, generated from the operation specs' input schemas so they cannot drift from them.", amending the one approved at 08:04Z with the line for a kb_upsert relationship, with the title reworded to match.
