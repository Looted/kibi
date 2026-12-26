---
title: The dsh plugin shows rows again after compaction and refuses a newer knowledge base
status: open
priority: must
required_evidence: tested
semantic_text: After dsh compacts an agent's context the dsh plugin must show a linked requirement again. In a knowledge base that a newer Kibi wrote the dsh plugin must give an agent only the upgrade notice.
rationale: Compaction drops what the agent was shown, and no host builds context from a knowledge base that a newer Kibi wrote.
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:12.287Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b0f928ede9bd60fd1580c74ab43baaa4ed2f47f138383b26178149bb11ec9d02
semantic_inventory:
  - claim_key: CLAIM-789857E63E5D7405
    claim_text: After dsh compacts an agent's context the dsh plugin must show a linked requirement again
    role: normative
    status: modeled
    span:
      start: 0
      end: 89
  - claim_key: CLAIM-823D3FAA27F103CE
    claim_text: In a knowledge base that a newer Kibi wrote the dsh plugin must give an agent only the upgrade notice
    role: normative
    status: modeled
    span:
      start: 91
      end: 192
logic_claims:
  - CLAIM-789857E63E5D7405
  - CLAIM-823D3FAA27F103CE
id: REQ-dsh-session-upkeep
type: req
approved_by: maintainer
---
After dsh compacts an agent's context the dsh plugin must show a linked requirement again. In a knowledge base that a newer Kibi wrote the dsh plugin must give an agent only the upgrade notice.

## Why

Compaction drops what the agent was shown, and no host builds context from a knowledge base that a newer Kibi wrote.

## Source

> Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent's. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
