---
title: A search engine reads the published site's robots.txt and sitemap
status: active
tags:
  - docs
  - site
origin:
  kind: agent
  recorded_at: '2026-12-02T19:12:15.930Z'
id: SCEN-docs-site-sitemap
type: scenario
---
Given the documentation site sources, when the site is built, then robots.txt allows all crawlers and names the sitemap under the published origin, and sitemap.xml lists the landing page, every catalog page and llms.txt under that origin, each of which the build wrote. packages/cli/tests/docs-site-pages.test.ts "publishes a sitemap and robots.txt that list only published pages under the published origin" exercises it.