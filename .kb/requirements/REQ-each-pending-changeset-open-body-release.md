---
title: Each pending changeset must open its body with a release marker that names one category (new,…
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
  approved_by: maintainer
  recorded_at: '2026-12-09T00:01:04.032Z'
rationale: Release notes were rebuilt by hand from the changesets and items, such as one release's performance work, were nearly missed; a changeset that carries its category and a user-facing entry makes the notes a by-product of the work.
semantic_text: Each pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 64a2f1d2e6d2f5336de40cc452ec80ddeefbe18159fea8a33df265a8447e0aba
semantic_inventory:
  - claim_key: CLAIM-9D4E4B0D7DD2C8DA
    claim_text: Each pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them
    role: normative
    status: missing
    span:
      start: 0
      end: 298
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-9D4E4B0D7DD2C8DA
id: REQ-each-pending-changeset-open-body-release
type: req
approval_ref: 'Maintainer decision, 2026-12-08, on the proposal "changesets carry a category and a highlight flag, checked by CI, plus a user-facing line and any measured numbers, and the release script generates draft notes grouped into New, Performance, Behaviour changes and Fixes with highlights on top": "Yes, please."'
---
Each pending changeset must open its body with a release marker that names one category (new, performance, behaviour, fix or internal) and an optional highlight, followed by a paragraph that opens with a bold title ending in a period, and bun run release:check must fail on a changeset without them.

## Context

Release notes were rebuilt by hand from the changesets and items, such as one release's performance work, were nearly missed; a changeset that carries its category and a user-facing entry makes the notes a by-product of the work.
