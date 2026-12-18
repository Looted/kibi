---
title: A typed string literal reads back as plain text
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-17T21:31:47.244Z'
rationale: A property-only kb_upsert on a requirement whose title held an unclosed parenthesis wrote the title back as a serialized typed literal, and a second one wrapped it again.
semantic_text: Kibi must read back a typed string literal from the store as its plain text, including a value with an unbalanced parenthesis inside its quotes, so that an update that leaves a field out never rewrites it wrapped in a literal.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4137935a54e517d2dd7e8aafd2a1535ddc3ba9c74a68b95a85256f6d02121d75
semantic_inventory:
  - claim_key: CLAIM-467E5A035D4EE229
    claim_text: Kibi must read back a typed string literal from the store as its plain text, including a value with an unbalanced parenthesis inside its quotes, so that an update that leaves a field out never rewrites it wrapped in a literal
    role: normative
    status: modeled
    span:
      start: 0
      end: 225
    subjects:
      - kibi.store.typed_string_literal
logic_claims:
  - CLAIM-467E5A035D4EE229
id: REQ-kibi-read-back-typed-string-literal
type: req
priority: must
required_evidence: tested
tags:
  - kb
  - upsert
---
Kibi must read back a typed string literal from the store as its plain text, including a value with an unbalanced parenthesis inside its quotes, so that an update that leaves a field out never rewrites it wrapped in a literal.

## Context

A property-only kb_upsert on a requirement whose title held an unclosed parenthesis wrote the title back as a serialized typed literal, and a second one wrapped it again.
