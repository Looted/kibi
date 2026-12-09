---
title: Telemetry events carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value, and false otherwise
status: open
priority: should
firmness: firm
required_evidence: tested
semantic_text: A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value. A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value.
semantic_clauses:
  - A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value.
  - A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value.
tags:
  - telemetry
  - agent-core
  - cli
  - mcp
origin:
  kind: human
  ref: Please do add it then and add a rule to agents.md so it's always used from this project.
  approved_by: maintainer
  recorded_at: '2026-12-09T17:07:31.526Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 26927d8f799f0156766a1a9523e74b3e720f57d1d740739b03416adbafce647b
semantic_inventory:
  - claim_key: CLAIM-4317E9D1986AE657
    claim_text: A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value
    role: normative
    status: modeled
    span:
      start: 0
      end: 95
  - claim_key: CLAIM-E3C65D08A778B023
    claim_text: A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value
    role: normative
    status: modeled
    span:
      start: 97
      end: 205
logic_claims:
  - CLAIM-4317E9D1986AE657
  - CLAIM-E3C65D08A778B023
id: REQ-kibi-telemetry-internal-marker
type: req
---
A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value. A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value.

## Context

The maintainer's own machines, the benchmark harness and agents working on Kibi send anonymous telemetry that is not product usage. The `internal` property lets the PostHog project hide those events with its internal-user filter. It changes nothing else: events are still recorded, the channel and every other field are as before, and the same rule applies to every host and to a setup with no host. packages/agent-core/src/usage-telemetry.ts adds the property to every event it queues (operations from the CLI and MCP server, and hook events from every host).

## Source

> Please do add it then and add a rule to agents.md so it's always used from this project.

Maintainer, 2026-12-09.
