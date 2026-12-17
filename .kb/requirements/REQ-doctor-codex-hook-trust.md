---
title: kibi doctor warns when Codex has not trusted the Kibi plugin's hooks
status: open
priority: should
tags:
  - cli
  - doctor
  - codex
rationale: 'Reason not stated: recorded from a Codex lane finding that the plugin looks active (skills and MCP tools load) while no hook runs.'
semantic_text: |-
  When the Kibi Codex plugin is enabled in Codex's config.toml and fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them.

  Codex runs a plugin's hooks only after the person trusts them, skips them without a message in codex exec, and asks again after every plugin update.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 14e7587dfa0e34cd60392cc190822bd2b52348de9ec3ae374f045c96777affa5
semantic_inventory:
  - claim_key: CLAIM-DBB38E8D00E37FFA
    claim_text: When the Kibi Codex plugin is enabled in Codex's config.toml
    role: condition
    status: missing
    span:
      start: 0
      end: 60
  - claim_key: CLAIM-1FDB2B2FFB758483
    claim_text: fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them
    role: normative
    status: missing
    span:
      start: 65
      end: 215
  - claim_key: CLAIM-F20B5A0801FF17A5
    claim_text: Codex runs a plugin's hooks only after the person trusts them, skips them without a message in codex exec, and asks again after every plugin update
    role: descriptive
    status: missing
    span:
      start: 218
      end: 365
logic_claims:
  - CLAIM-DBB38E8D00E37FFA
  - CLAIM-1FDB2B2FFB758483
  - CLAIM-F20B5A0801FF17A5
origin:
  kind: agent
  recorded_at: '2026-12-17T18:35:36.415Z'
id: REQ-doctor-codex-hook-trust
type: req
---
When the Kibi Codex plugin is enabled in Codex's config.toml and fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them.

Codex runs a plugin's hooks only after the person trusts them, skips them without a message in codex exec, and asks again after every plugin update.

## Context

Reason not stated: recorded from a Codex lane finding that the plugin looks active (skills and MCP tools load) while no hook runs.
