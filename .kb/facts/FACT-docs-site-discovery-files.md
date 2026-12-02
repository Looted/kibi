---
title: The documentation site publishes JSON-LD on every page, llms-full.txt and a noindex 404 page
status: active
fact_kind: property_value
subject_key: docs.site
property_key: publishes_discovery_metadata
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every catalog page, and a 404 page that search engines do not index
text_ref: REQ-documentation-site-build-publish-json-ld
tags:
  - docs
  - site
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-02T18:52:10.153Z'
claim_key: CLAIM-23D6E8A6FC111495
id: FACT-docs-site-discovery-files
type: fact
---
The documentation site build renders JSON-LD from the catalog, the landing FAQ and the release manifest, writes llms-full.txt from every catalog source, and writes a 404 page marked noindex.