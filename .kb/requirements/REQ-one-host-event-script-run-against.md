---
title: One host event script runs against every hook runner and both OpenCode entries
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T16:07:02.634Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: A write route missed by one host's hooks went unnoticed because each host was tested with its own scenarios, and a host that lacks an event was skipped silently.
semantic_text: One host event script must run against every built hook runner and both OpenCode plugin entries in the host matrix test.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: dddab3946b2c45970bd11f9e27884971c09a9fbc27ae7a7c716915b1b9eb6ef1
semantic_inventory:
  - claim_key: CLAIM-FDC0AE54FD7BD1C8
    claim_text: One host event script must run against every built hook runner and both OpenCode plugin entries in the host matrix test
    role: normative
    status: modeled
    span:
      start: 0
      end: 119
logic_claims:
  - CLAIM-FDC0AE54FD7BD1C8
id: REQ-one-host-event-script-run-against
type: req
semantic_clauses:
  - One host event script must run against every built hook runner and both OpenCode plugin entries in the host matrix test.
required_evidence: tested
---
One host event script must run against every built hook runner and both OpenCode plugin entries in the host matrix test.

## Context

A write route missed by one host's hooks went unnoticed because each host was tested with its own scenarios. The events a host lacks are listed in one capability table that the test reads, so a gap is explicit and nothing is skipped silently.
