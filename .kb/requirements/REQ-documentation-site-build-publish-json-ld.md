---
title: Documentation site publishes structured data, llms-full.txt and a 404 page
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-02T18:52:19.209Z'
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-02, on the documentation site discoverability requirements: "Approve both as written".'
semantic_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every catalog page, and a 404 page that search engines do not index.
rationale: Search engines and AI answer engines cite tools they can identify; a December 2026 discoverability audit found the documentation site had no structured data, no full-text file for language models and no 404 page.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2d3eaccfb73cf005e152ce2338f9c2b34a2d6ab078f710b29850871ddca6d252
semantic_inventory:
  - claim_key: CLAIM-23D6E8A6FC111495
    claim_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every catalog page, and a 404 page that search engines do not index
    role: normative
    status: modeled
    span:
      start: 0
      end: 187
    subjects:
      - docs.site
logic_claims:
  - CLAIM-23D6E8A6FC111495
id: REQ-documentation-site-build-publish-json-ld
type: req
required_evidence: tested
---
The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every catalog page, and a 404 page that search engines do not index.

## Context

Search engines and AI answer engines cite tools they can identify; a December 2026 discoverability audit found the documentation site had no structured data, no full-text file for language models and no 404 page.
