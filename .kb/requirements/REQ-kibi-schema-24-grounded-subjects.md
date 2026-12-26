---
title: Grounded claims on undefined subjects are reported only from schema 24
status: open
required_evidence: tested
semantic_text: Kibi must not report a claim grounded on an undefined subject on a knowledge base older than schema 24.
rationale: Such a claim was green before, so upgrading Kibi alone must not turn kibi check red.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f4c262b5d6b9bd2ca5c43f17fcbe698bc4473c0a396c75f9ecbe8141e34ae191
semantic_inventory:
  - claim_key: CLAIM-8B9462D800E23E95
    claim_text: Kibi must not report a claim grounded on an undefined subject on a knowledge base older than schema 24
    role: normative
    status: modeled
    span:
      start: 0
      end: 102
logic_claims:
  - CLAIM-8B9462D800E23E95
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-26, approving schema 24, which reports claims grounded on undefined or archived subjects, and the subject hygiene requirements: "Approve schema 24 and the 4 rules"'
  approved_by: maintainer
  recorded_at: '2026-12-26T18:20:53.000Z'
id: REQ-kibi-schema-24-grounded-subjects
type: req
firmness: default
---
Kibi must not report a claim grounded on an undefined subject on a knowledge base older than schema 24.

## Context

Such a claim was green before, so upgrading Kibi alone must not turn kibi check red.
