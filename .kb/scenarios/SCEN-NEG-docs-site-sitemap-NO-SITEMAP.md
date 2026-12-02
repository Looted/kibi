---
title: A documentation site build whose sitemap leaves out a published page is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-02T19:12:20.157Z'
id: SCEN-NEG-docs-site-sitemap-NO-SITEMAP
type: scenario
---
Given the documentation site sources, when a build would publish no sitemap.xml or no robots.txt naming it, then the docs-site pages test fails: it reads both files from the build output and expects the sitemap to list every published page under the published origin. packages/cli/tests/docs-site-pages.test.ts "publishes a sitemap and robots.txt that list only published pages under the published origin" exercises it.