---
title: A capability plugin mode shall be replace, augment or shadow
status: open
firmness: default
priority: must
required_evidence: tested
origin:
  kind: human
  ref: 'Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.'
  recorded_at: '2026-12-22T10:48:33.742Z'
tags:
  - proof
rationale: Maintainer instructed to supersede the rule and allow offline semantic classifiers in kb_plan_bootstrap alongside kb_semantic_advisor and kb_compile_intent while keeping plans deterministic and read-only. packages/plugin-sdk/src defines the plugin vocabulary REQ-capability-plugin-protocol-v1 fixes, and packages/cli/src/plugins/external-allowlist.ts limits where REQ-capability-plugin-activation-disclosure-v1 lets an external classifier load. Each set is stated here so it is proved against the SDK and the allowlist.
semantic_text: A capability plugin mode shall be replace, augment or shadow. An ontology pack polarity shall be assert or deny. A semantic lane shall be strict_property, predicate, rule, observation_review or none. A semantic signal kind shall be normative_modal, numeric_cardinality, numeric_threshold, conditional, permission or state_or_default. An external semantic classifier shall load only for kb_semantic_advisor, kb_compile_intent or kb_plan_bootstrap.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f00f724ef0fb7d3e20598558476e7e04369e207673e51e106e7764976f1a5f80
semantic_inventory:
  - claim_key: CLAIM-9E9ED39996A9AE28
    claim_text: A capability plugin mode shall be replace, augment or shadow
    role: normative
    status: modeled
    span:
      start: 0
      end: 60
  - claim_key: CLAIM-29C261A1A9DA5FDB
    claim_text: An ontology pack polarity shall be assert or deny
    role: normative
    status: modeled
    span:
      start: 62
      end: 111
  - claim_key: CLAIM-B15674FBA5592F7B
    claim_text: A semantic lane shall be strict_property, predicate, rule, observation_review or none
    role: normative
    status: modeled
    span:
      start: 113
      end: 198
  - claim_key: CLAIM-674F7648CC43012D
    claim_text: A semantic signal kind shall be normative_modal, numeric_cardinality, numeric_threshold, conditional, permission or state_or_default
    role: normative
    status: modeled
    span:
      start: 200
      end: 332
  - claim_key: CLAIM-AC26B2B8712572C7
    claim_text: An external semantic classifier shall load only for kb_semantic_advisor, kb_compile_intent or kb_plan_bootstrap
    role: normative
    status: modeled
    span:
      start: 334
      end: 445
logic_claims:
  - CLAIM-9E9ED39996A9AE28
  - CLAIM-29C261A1A9DA5FDB
  - CLAIM-B15674FBA5592F7B
  - CLAIM-674F7648CC43012D
  - CLAIM-AC26B2B8712572C7
id: REQ-capability-plugin-vocabulary-v2
type: req
---
A capability plugin mode shall be replace, augment or shadow. An ontology pack polarity shall be assert or deny. A semantic lane shall be strict_property, predicate, rule, observation_review or none. A semantic signal kind shall be normative_modal, numeric_cardinality, numeric_threshold, conditional, permission or state_or_default. An external semantic classifier shall load only for kb_semantic_advisor, kb_compile_intent or kb_plan_bootstrap.

## Why this changed

Maintainer instructed to supersede the rule and allow offline semantic classifiers in kb_plan_bootstrap alongside kb_semantic_advisor and kb_compile_intent while keeping plans deterministic and read-only. packages/plugin-sdk/src defines the plugin vocabulary REQ-capability-plugin-protocol-v1 fixes, and packages/cli/src/plugins/external-allowlist.ts limits where REQ-capability-plugin-activation-disclosure-v1 lets an external classifier load. Each set is stated here so it is proved against the SDK and the allowlist.

## Context

Maintainer instructed to supersede the rule and allow offline semantic classifiers in kb_plan_bootstrap alongside kb_semantic_advisor and kb_compile_intent while keeping plans deterministic and read-only. packages/plugin-sdk/src defines the plugin vocabulary REQ-capability-plugin-protocol-v1 fixes, and packages/cli/src/plugins/external-allowlist.ts limits where REQ-capability-plugin-activation-disclosure-v1 lets an external classifier load. Each set is stated here so it is proved against the SDK and the allowlist.

## Source

> Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.
