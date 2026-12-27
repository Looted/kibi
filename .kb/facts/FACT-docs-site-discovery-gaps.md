---
title: No published documentation page lacks its JSON-LD, llms-full.txt, llms-reference.txt or the noindex 404 page
status: active
fact_kind: property_value
subject_key: kibi.docs.site
property_key: published_pages_missing_discovery_metadata
operator: eq
value_type: int
value_int: 0
polarity: require
claim_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every guide page, llms-reference.txt holding the full text of every reference page, and a 404 page that search engines do not index
text_ref: REQ-documentation-site-build-publish-json-ld
tags:
  - docs
  - site
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-02T19:20:06.815Z'
claim_key: CLAIM-D429ADC4E5C215D0
id: FACT-docs-site-discovery-gaps
type: fact
---
The site build renders JSON-LD for the landing page and every catalog page from the catalog, writes llms-full.txt from every guide source and llms-reference.txt from every reference source, and writes a noindex 404 page, so no published page is left without them.