---
title: Documentation site publishes structured data, llms-full.txt, llms-reference.txt and a 404 page
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-09, on shortening llms-full.txt (proposal: "llms-full.txt is 906 KB ... A shorter version holding the guide only, with the reference left out, would get read in full."): "Yes, please."'
  recorded_at: '2026-12-09T13:16:49.294Z'
semantic_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every guide page, llms-reference.txt holding the full text of every reference page, and a 404 page that search engines do not index.
rationale: Search engines and AI answer engines cite tools they can identify; a December 2026 discoverability audit found the documentation site had no structured data, no full-text file for language models and no 404 page. llms-full.txt held every page (906 KB), too large for most AI fetchers, so it holds the guide only and the reference pages are in llms-reference.txt.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 264d7e06e122a8483a120fc68327a500641a025f9201a427b789758aa985ab3d
semantic_inventory:
  - claim_key: CLAIM-D429ADC4E5C215D0
    claim_text: The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every guide page, llms-reference.txt holding the full text of every reference page, and a 404 page that search engines do not index
    role: normative
    status: modeled
    span:
      start: 0
      end: 251
    subjects:
      - kibi.docs.site
logic_claims:
  - CLAIM-D429ADC4E5C215D0
id: REQ-documentation-site-build-publish-json-ld
type: req
required_evidence: tested
---
The documentation site build must publish JSON-LD structured data on every page, llms-full.txt holding the full text of every guide page, llms-reference.txt holding the full text of every reference page, and a 404 page that search engines do not index.

## Context

Search engines and AI answer engines cite tools they can identify; a December 2026 discoverability audit found the documentation site had no structured data, no full-text file for language models and no 404 page.

llms-full.txt was 906 KB with every page in it, too large for most AI fetchers, which cut it off. On 2026-12-09 the maintainer approved holding only the guide pages in llms-full.txt and moving the reference pages to llms-reference.txt, in answer to the proposal "llms-full.txt is 906 KB ... A shorter version holding the guide only, with the reference left out, would get read in full."

## Source

> "Approve both as written" (2026-12-02, the original requirement)
> "Yes, please." (2026-12-09, the guide and reference split)
