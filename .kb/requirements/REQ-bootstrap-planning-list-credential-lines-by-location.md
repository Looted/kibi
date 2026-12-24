---
title: Bootstrap planning must list a documentation line with a credential by location only, never copying it
status: open
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the two credential rules for the new design: "Approve both rules".'
  approved_by: maintainer
  recorded_at: '2026-12-24T19:51:36.627Z'
approved_by: maintainer
required_evidence: tested
rationale: A plan is written into the knowledge base, so a secret copied from a document would be stored and shared with the repository. Recognizable means the tested set of credential names and value shapes; a secret written in ordinary words is outside what Kibi can detect.
semantic_text: Bootstrap planning must not copy a documentation line or heading that names a credential or holds a recognizable credential value; it must list the line by location only.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8ebb489575b5c050dc1a26b37677bf8b11e2f46e5e1410881cbba35d2b4e7e81
semantic_inventory:
  - claim_key: CLAIM-AA7BD2F2F6FB3116
    claim_text: Bootstrap planning must not copy a documentation line or heading that names a credential or holds a recognizable credential value
    role: normative
    status: modeled
    span:
      start: 0
      end: 129
  - claim_key: CLAIM-48E8A25B2033AAB6
    claim_text: it must list the line by location only
    role: normative
    status: modeled
    span:
      start: 131
      end: 169
logic_claims:
  - CLAIM-AA7BD2F2F6FB3116
  - CLAIM-48E8A25B2033AAB6
id: REQ-bootstrap-planning-list-credential-lines-by-location
type: req
---
Bootstrap planning must not copy a documentation line or heading that names a credential or holds a recognizable credential value; it must list the line by location only.

## Context

A plan is written into the knowledge base, so a secret copied from a document would be stored and shared with the repository. Recognizable means the tested set of credential names and value shapes; a secret written in ordinary words is outside what Kibi can detect.

## Source

> Maintainer decision, 2026-12-24, on the two credential rules for the new design: "Approve both rules".

## Why this changed

A plan is written into the knowledge base, so a secret copied from a document would be stored and shared with the repository. Recognizable means the tested set of credential names and value shapes; a secret written in ordinary words is outside what Kibi can detect.
