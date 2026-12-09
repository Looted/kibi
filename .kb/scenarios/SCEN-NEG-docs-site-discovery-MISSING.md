---
title: A documentation site build without structured data, llms-full.txt, llms-reference.txt or the 404 page is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-02T19:16:13.976Z'
id: SCEN-NEG-docs-site-discovery-MISSING
type: scenario
---
Given the documentation site sources, when a build would publish a catalog page without its TechArticle JSON-LD, a landing page whose FAQ structured data differs from the questions it shows, no llms-full.txt, no llms-reference.txt, a guide page missing from llms-full.txt or a reference page outside llms-reference.txt, or no noindex 404.html, then the docs-site discovery test fails: it reads each of them from the build output. packages/cli/tests/docs-site-discovery.test.ts exercises it.