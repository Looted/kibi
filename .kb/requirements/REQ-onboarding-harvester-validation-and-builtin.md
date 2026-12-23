---
title: Onboarding harvester closed-set validation and builtin baseline
status: open
semantic_text: Onboarding harvester validation must enforce closed-set containment against supplied span, symbol, test, and requirement keys while providing a deterministic offline builtin baseline.
rationale: Maintainer approved adding offline onboarding harvesting so untrusted plugin outputs never introduce foreign keys or unverified confidence scores.
firmness: firm
required_evidence: tested
origin:
  kind: human
  ref: Separate @getkibi/plugin-onboarding package, offered in kb_plan_bootstrap pluginOffers alongside @getkibi/plugin-local-semantic.
  recorded_at: '2026-12-22T11:04:21.220Z'
tags:
  - plugins
  - onboarding
  - bootstrap
  - offline
approved_by: maintainer
approval_ref: Separate @getkibi/plugin-onboarding package, offered in kb_plan_bootstrap pluginOffers alongside @getkibi/plugin-local-semantic.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b77d2700e54e3eea9038ee8b1663314391d27cb6cc5cb3aad9d5ee50b07f4c51
semantic_inventory:
  - claim_key: CLAIM-28D4D8AD49A7EF14
    claim_text: Onboarding harvester validation must enforce closed-set containment against supplied span, symbol, test, and requirement keys while providing a deterministic offline builtin baseline
    role: normative
    status: modeled
    span:
      start: 0
      end: 182
logic_claims:
  - CLAIM-28D4D8AD49A7EF14
id: REQ-onboarding-harvester-validation-and-builtin
type: req
---
Onboarding harvester validation must enforce closed-set containment against supplied span, symbol, test, and requirement keys while providing a deterministic offline builtin baseline.

## Context

Maintainer approved adding offline onboarding harvesting so untrusted plugin outputs never introduce foreign keys or unverified confidence scores.

## Source

> Separate @getkibi/plugin-onboarding package, offered in kb_plan_bootstrap pluginOffers alongside @getkibi/plugin-local-semantic.
