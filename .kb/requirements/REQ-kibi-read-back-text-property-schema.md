---
title: Kibi must read back the text of a property that its schema does not declare as a list as the same string, including text that starts with [ and ends with ]
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:49:33.410Z'
rationale: A title or string value written in square brackets came back split into a list, so the next update wrote a different value than the person had stored.
semantic_text: Kibi must read back the text of a property that its schema does not declare as a list as the same string, including text that starts with [ and ends with ].
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 432453bc403477a0a45cc4d4e72f21515be893026396a5e13f702158e671b29f
semantic_inventory:
  - claim_key: CLAIM-33C4DE7C5D450C8F
    claim_text: Kibi must read back the text of a property that its schema does not declare as a list as the same string, including text that starts with [ and ends with ]
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.store.scalar_text_property
logic_claims:
  - CLAIM-33C4DE7C5D450C8F
id: REQ-kibi-read-back-text-property-schema
type: req
required_evidence: tested
approved_by: maintainer
---
Kibi must read back the text of a property that its schema does not declare as a list as the same string, including text that starts with [ and ends with ].

## Context

A title or string value written in square brackets came back split into a list, so the next update wrote a different value than the person had stored.
