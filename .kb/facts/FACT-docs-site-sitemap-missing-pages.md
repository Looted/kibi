---
title: No published documentation page is missing from the sitemap
status: active
fact_kind: property_value
subject_key: kibi.docs.site
property_key: published_pages_missing_from_sitemap
operator: eq
value_type: int
value_int: 0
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
  recorded_at: '2026-12-02T19:13:49.532Z'
id: FACT-docs-site-sitemap-missing-pages
type: fact
---
The site build writes sitemap.xml and robots.txt from the catalog, so no published page (the landing page, a catalog page or llms.txt) is left out of the sitemap, and robots.txt names it.