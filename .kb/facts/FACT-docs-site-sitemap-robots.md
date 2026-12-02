---
title: The documentation site publishes sitemap.xml and robots.txt under the published origin
status: active
fact_kind: property_value
subject_key: docs.site
property_key: publishes_sitemap_and_robots
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-1DB2F42A6A0641EE
claim_text: The documentation site build must publish sitemap.xml listing the landing page, every catalog page and llms.txt under the published site origin, and robots.txt that allows all crawlers and names that sitemap
text_ref: REQ-documentation-site-build-publish-sitemap-xml
tags:
  - docs
  - site
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-02T17:22:26.321Z'
id: FACT-docs-site-sitemap-robots
type: fact
---
The documentation site build writes sitemap.xml and robots.txt from the catalog, so they list only published pages under the published origin.