---
title: A pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
  approved_by: maintainer
  recorded_at: '2026-12-09T00:01:04.032Z'
rationale: Release notes were rebuilt by hand from the changesets and items, such as one release's performance work, were nearly missed; a changeset that carries its category and a user-facing entry makes the notes a by-product of the work.
semantic_text: A pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8ea2df548b7f3db6d73208727087712289b472eeb3a6123f01df06359813e5d8
semantic_inventory:
  - claim_key: CLAIM-D73E7A31F8303C9B
    claim_text: A pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them
    role: normative
    status: modeled
    span:
      start: 0
      end: 295
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-D73E7A31F8303C9B
id: REQ-each-pending-changeset-open-body-release
type: req
approval_ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
required_evidence: tested
---
A pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them.

## Context

The release notes were rebuilt by hand from the changesets and items, such as one release's performance work, were nearly missed; a changeset that carries its category and a user-facing entry makes the notes a by-product of the work.
