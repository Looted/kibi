---
title: Search and answer engines read the published site's structured data and full text
status: active
tags:
  - docs
  - site
origin:
  kind: agent
  recorded_at: '2026-12-02T19:16:12.625Z'
id: SCEN-docs-site-discovery
type: scenario
---
Given the documentation site sources, when the site is built, then the landing page carries JSON-LD for Kibi as a SoftwareApplication with every FAQ question it shows, every catalog page carries a TechArticle with a breadcrumb, llms.txt names llms-full.txt and llms-reference.txt, llms-full.txt holds the text of every guide page in catalog order and none of the reference pages, llms-reference.txt holds the text of every reference page in catalog order, and 404.html is marked noindex with root-absolute links. packages/cli/tests/docs-site-discovery.test.ts exercises it.