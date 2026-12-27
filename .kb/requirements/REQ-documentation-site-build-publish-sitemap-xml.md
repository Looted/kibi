---
title: Documentation site publishes a sitemap and robots.txt
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-02T17:21:09.907Z'
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-02, on the documentation site discoverability requirements: "Approve both as written".'
rationale: The site moves to its own domain, getkibi.dev, and search engines need a sitemap under the new origin to index it.
semantic_text: The documentation site build must publish sitemap.xml listing the landing page, every catalog page and llms.txt under the published site origin, and robots.txt that allows all crawlers and names that sitemap.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7e33cb311e94e1a173d8ad34af3327b6e3ff959a1702a46e144ea0e5101d67b8
semantic_inventory:
  - claim_key: CLAIM-1DB2F42A6A0641EE
    claim_text: The documentation site build must publish sitemap.xml listing the landing page, every catalog page and llms.txt under the published site origin, and robots.txt that allows all crawlers and names that sitemap
    role: normative
    status: modeled
    span:
      start: 0
      end: 207
    subjects:
      - kibi.docs.site
logic_claims:
  - CLAIM-1DB2F42A6A0641EE
id: REQ-documentation-site-build-publish-sitemap-xml
type: req
required_evidence: tested
---
The documentation site build must publish sitemap.xml listing the landing page, every catalog page and llms.txt under the published site origin, and robots.txt that allows all crawlers and names that sitemap.

## Context

The site moves to its own domain, getkibi.dev, and search engines need a sitemap under the new origin to index it.

## Source

> Maintainer decision, 2026-12-02, on the documentation site discoverability requirements: "Approve both as written".
