---
title: CI verifies every shipped host MCP launcher against the real workspace without silent skips
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: CI must run a real-workspace contract test that verifies every shipped host MCP launcher exposes the full kb_* tool list against this repository without silently skipping when prerequisites are missing.
rationale: Synthetic unit fixtures and self-skipping contract tests missed the @getkibi/mcp rename across all host MCP launchers; tying a real-workspace multi-host contract test into CI prevents launcher resolution regressions from shipping.
origin:
  kind: human
  ref: 'Maintainer request on 2026-12-21: "Also investigate how we can better tie our units to code so regressions like this never happen. I''m looking for a process change, not simply fixing existing bug alone." -> "Yes, please."'
  recorded_at: '2026-12-21T08:11:00.677Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7d649f5fa4b50066171f50cf2fa77e6f2071c2207e24bb625dd4bcc49acfd634
semantic_inventory:
  - claim_key: CLAIM-D11009A76E6F564F
    claim_text: CI must run a real-workspace contract test that verifies every shipped host MCP launcher exposes the full kb_* tool list against this repository without silently skipping when prerequisites are missing
    role: normative
    status: modeled
    span:
      start: 0
      end: 201
    subjects:
      - kibi.ci.host_launcher_contract
logic_claims:
  - CLAIM-D11009A76E6F564F
id: REQ-host-launchers-real-workspace-ci
type: req
---
CI must run a real-workspace contract test that verifies every shipped host MCP launcher exposes the full kb_* tool list against this repository without silently skipping when prerequisites are missing.

## Context

Synthetic unit fixtures and self-skipping contract tests missed the @getkibi/mcp rename across all host MCP launchers; tying a real-workspace multi-host contract test into CI prevents launcher resolution regressions from shipping.

## Source

> Maintainer request on 2026-12-21: "Also investigate how we can better tie our units to code so regressions like this never happen. I'm looking for a process change, not simply fixing existing bug alone." -> "Yes, please."
