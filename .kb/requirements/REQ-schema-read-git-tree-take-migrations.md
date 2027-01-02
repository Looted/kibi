---
title: A schema read from a Git tree must take its migrations and kibi.schemas entries only from that tree
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2027-01-01, on how the commit check reads and compares a schema: "Approve both rules"'
  recorded_at: '2027-01-01T10:12:45.623Z'
rationale: A file the working tree holds, or one the copy of the tree leaves out, would show a schema that no commit builds.
semantic_text: A schema read from a Git tree must take its migrations and kibi.schemas entries only from that tree. A schema read from a Git tree must be refused when it cannot be read whole.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 457cafabc5d837c566f95d26e4a4ec0a51666a7561b3fc9cd16818426ea5ed7a
semantic_inventory:
  - claim_key: CLAIM-5B077B91D57E0A4E
    claim_text: A schema read from a Git tree must take its migrations and kibi.schemas entries only from that tree
    role: normative
    status: modeled
    span:
      start: 0
      end: 99
    subjects:
      - kibi.schema_tree
  - claim_key: CLAIM-0D85814D5266EB7E
    claim_text: A schema read from a Git tree must be refused when it cannot be read whole
    role: normative
    status: modeled
    span:
      start: 101
      end: 175
    subjects:
      - kibi.schema_tree
logic_claims:
  - CLAIM-5B077B91D57E0A4E
  - CLAIM-0D85814D5266EB7E
id: REQ-schema-read-git-tree-take-migrations
type: req
required_evidence: tested
---
A schema read from a Git tree must take its migrations and kibi.schemas entries only from that tree. A schema read from a Git tree must be refused when it cannot be read whole.

## Context

A file the working tree holds, or one the copy of the tree leaves out, would show a schema that no commit builds.
