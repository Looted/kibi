---
title: CLI host composition and allowlist for onboarding harvesters
status: open
semantic_text: CLI onboarding harvester composition must gate external providers behind EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS and fall back to the builtin baseline on invalid output.
rationale: Scopes CLI host registry resolution, allowlist gating, and replace/augment/shadow composition for kibi.onboarding-harvester.v1 cleanly under the symbol-fanout threshold.
firmness: default
required_evidence: tested
origin:
  kind: human
  ref: 'Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.'
  recorded_at: '2026-12-22T11:04:49.934Z'
tags:
  - plugins
  - onboarding
  - bootstrap
  - offline
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ed6e147935fbb5cf51071343d799d013c93aa44ab239aea6f837708d04c6a28f
semantic_inventory:
  - claim_key: CLAIM-6083176EBA15B058
    claim_text: CLI onboarding harvester composition must gate external providers behind EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS and fall back to the builtin baseline on invalid output
    role: normative
    status: modeled
    span:
      start: 0
      end: 169
logic_claims:
  - CLAIM-6083176EBA15B058
id: REQ-onboarding-harvester-host-composition
type: req
---
CLI onboarding harvester composition must gate external providers behind EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS and fall back to the builtin baseline on invalid output.

## Context

Scopes CLI host registry resolution, allowlist gating, and replace/augment/shadow composition for kibi.onboarding-harvester.v1 cleanly under the symbol-fanout threshold.

## Source

> Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.
