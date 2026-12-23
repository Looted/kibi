---
title: The built-in claim similarity threshold shall be 0.75
status: open
firmness: firm
priority: must
origin:
  kind: human
  ref: 'Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.'
  recorded_at: '2026-12-22T10:47:23.585Z'
tags:
  - proof
rationale: Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap so plans stay deterministic and read-only while leveraging local vocabulary alignment. The built-in vocabulary alignment reuses an existing claim only above its similarity threshold, and an external provider may run only for the operations on its allowlist (REQ-kibi-vocabulary-alignment-capability). Each value is stated here so it is proved against its constant.
semantic_text: The built-in claim similarity threshold shall be 0.75. An external vocabulary alignment provider shall run only for kb_model_requirement or kb_plan_bootstrap.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 61b4685878e4d45834b17870e584176a353fd936cdefb5946e20e76a907f0f0a
semantic_inventory:
  - claim_key: CLAIM-50F8B11033E58CB8
    claim_text: The built-in claim similarity threshold shall be 0.75
    role: normative
    status: modeled
    span:
      start: 0
      end: 53
  - claim_key: CLAIM-1CBAF9C43860C95E
    claim_text: An external vocabulary alignment provider shall run only for kb_model_requirement or kb_plan_bootstrap
    role: normative
    status: modeled
    span:
      start: 55
      end: 157
logic_claims:
  - CLAIM-50F8B11033E58CB8
  - CLAIM-1CBAF9C43860C95E
id: REQ-kibi-vocabulary-alignment-settings-v2
type: req
required_evidence: tested
---
The built-in claim similarity threshold shall be 0.75. An external vocabulary alignment provider shall run only for kb_model_requirement or kb_plan_bootstrap.

## Why this changed

Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap so plans stay deterministic and read-only while leveraging local vocabulary alignment. The built-in vocabulary alignment reuses an existing claim only above its similarity threshold, and an external provider may run only for the operations on its allowlist (REQ-kibi-vocabulary-alignment-capability). Each value is stated here so it is proved against its constant.

## Context

Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap so plans stay deterministic and read-only while leveraging local vocabulary alignment. The built-in vocabulary alignment reuses an existing claim only above its similarity threshold, and an external provider may run only for the operations on its allowlist (REQ-kibi-vocabulary-alignment-capability). Each value is stated here so it is proved against its constant.

## Source

> Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.
