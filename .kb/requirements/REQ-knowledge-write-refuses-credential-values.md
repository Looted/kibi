---
title: A knowledge write or staged knowledge change that holds a credential value must be refused, naming the field and not the value
status: open
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the two credential rules for the new design: "Approve both rules".'
  approved_by: maintainer
  recorded_at: '2026-12-25T00:50:55.314Z'
approved_by: maintainer
required_evidence: tested
rationale: A plan is written into the knowledge base, so a secret copied from a document would be stored and shared with the repository. Recognizable means the tested set of credential names and value shapes; a secret written in ordinary words is outside what Kibi can detect.
semantic_text: Kibi must refuse a knowledge write, and a staged knowledge base change, whose text holds a recognizable credential value, naming the field and not the value.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 26b27e5b650df82f2f13543fb6f01e57b52ee36591a7ad7ac593a5893c4ee27d
semantic_inventory:
  - claim_key: CLAIM-BBDFF9A8683522D3
    claim_text: Kibi must refuse a knowledge write, and a staged knowledge base change, whose text holds a recognizable credential value, naming the field and not the value
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
logic_claims:
  - CLAIM-BBDFF9A8683522D3
id: REQ-knowledge-write-refuses-credential-values
type: req
---
Kibi must refuse a knowledge write, and a staged knowledge base change, whose text holds a recognizable credential value, naming the field and not the value.

## Context

A plan is written into the knowledge base, so a secret copied from a document would be stored and shared with the repository. Recognizable means the tested set of credential names and value shapes; a secret written in ordinary words is outside what Kibi can detect.

## Source

> Maintainer decision, 2026-12-24, on the two credential rules for the new design: "Approve both rules".
