---
title: kibi doctor warns when Codex has not trusted the Kibi plugin's hooks
status: open
priority: should
tags:
  - cli
  - doctor
  - codex
rationale: 'Reason not stated: recorded from a Codex lane finding that the plugin looks active (skills and MCP tools load) while no hook runs.'
semantic_text: When the Kibi Codex plugin is enabled in Codex's config.toml and fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a61d269f60c71b4f853c3badab1cfe562efa5057289d2b62969b2eb0f7b42136
semantic_inventory:
  - claim_key: CLAIM-DBB38E8D00E37FFA
    claim_text: When the Kibi Codex plugin is enabled in Codex's config.toml
    role: condition
    status: modeled
    span:
      start: 0
      end: 60
  - claim_key: CLAIM-1FDB2B2FFB758483
    claim_text: fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them
    role: normative
    status: modeled
    span:
      start: 65
      end: 215
logic_claims:
  - CLAIM-DBB38E8D00E37FFA
  - CLAIM-1FDB2B2FFB758483
origin:
  kind: agent
  recorded_at: '2026-12-17T18:35:36.415Z'
id: REQ-doctor-codex-hook-trust
type: req
---
When the Kibi Codex plugin is enabled in Codex's config.toml and fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them.

## Context

Codex runs a plugin's hooks only after the person trusts them, skips them without a message in codex exec, and asks again after every plugin update.