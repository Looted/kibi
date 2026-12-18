---
title: Kibi refuses a knowledge base written by a newer Kibi and says to upgrade
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - migration
  - schema
  - umbrella
semantic_text: Every Kibi command, MCP tool and agent hook refuses a knowledge base whose manifest records a newer schema than it supports, and tells the person to upgrade Kibi, instead of reading part of it or quarantining what it cannot parse.
rationale: A released Kibi refused a newer schema only in kibi migrate, so after the schema 22 bump an older Kibi synced the project and quarantined every test whose receipt carried case_witnesses; refusing everywhere with one upgrade message keeps a mixed-version team from silently losing records.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-18, approving this requirement as written: "Approve as written".'
  recorded_at: '2026-12-18T12:38:54.968Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 800c18dd81d7dbf8ddeb813032211a09966136a8a64e796e2ef3a49a31d6df25
semantic_inventory:
  - claim_key: CLAIM-A8A44ADE0E6557C9
    claim_text: Every Kibi command, MCP tool and agent hook refuses a knowledge base whose manifest records a newer schema than it supports, and tells the person to upgrade Kibi, instead of reading part of it or quarantining what it cannot parse
    role: normative
    status: modeled
    span:
      start: 0
      end: 229
    subjects:
      - kibi.kb_schema.newer_refusal
logic_claims:
  - CLAIM-A8A44ADE0E6557C9
id: REQ-kibi-refuse-newer-kb-schema
type: req
---
Every Kibi command, MCP tool and agent hook refuses a knowledge base whose manifest records a newer schema than it supports, and tells the person to upgrade Kibi, instead of reading part of it or quarantining what it cannot parse.

## Context

A released Kibi refused a newer schema only in kibi migrate, so after the schema 22 bump an older Kibi synced the project and quarantined every test whose receipt carried case_witnesses; refusing everywhere with one upgrade message keeps a mixed-version team from silently losing records.

## Source

> Maintainer decision, 2026-12-18, approving this requirement as written: "Approve as written".
