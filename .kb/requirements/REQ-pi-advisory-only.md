---
title: The Pi extension only advises and stays out of other projects
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The Pi extension must never block a tool call and must stay silent outside a Kibi workspace.
rationale: Only the commit gate blocks; a hook that stops a call halts a session nobody is watching, and Pi runs extensions in its own process, in any project.
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:11.452Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8d248e83ef9c8ae565feb189a25b2d2970ae0c178e98ec3cb5b939347b8583f6
semantic_inventory:
  - claim_key: CLAIM-D7EE39852B4FC8C9
    claim_text: The Pi extension must never block a tool call and must stay silent outside a Kibi workspace
    role: normative
    status: modeled
    span:
      start: 0
      end: 91
    subjects:
      - kibi.pi.advisory
logic_claims:
  - CLAIM-D7EE39852B4FC8C9
id: REQ-pi-advisory-only
type: req
approved_by: maintainer
---
The Pi extension must never block a tool call and must stay silent outside a Kibi workspace.

## Context

Only the commit gate blocks; a hook that stops a call halts a session nobody is watching, and Pi runs extensions in its own process, in any project. Pi support was asked for by the maintainer.

## Source

> Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
