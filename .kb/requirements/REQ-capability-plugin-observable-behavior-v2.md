---
title: Undeclared, path, and global plugin package names are invalid resolution inputs and must fail closed
status: open
firmness: default
required_evidence: tested
origin:
  kind: human
  ref: 'Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.'
  recorded_at: '2026-12-22T10:50:02.223Z'
tags:
  - plugins
rationale: 'Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap while keeping plans deterministic and read-only and preserving fail-closed package loading. The first version had no end-to-end proof of activation, rejection, mode and fallback. This requirement states the behavior a user can observe, so it could be proved through a real install. Maintenance paths stay builtin-only so checks stay deterministic. Source: Commit "prove observable plugin behavior and configure Jev from the environment"; ADR "Builtin semantics".'
semantic_text: Undeclared, path, and global plugin package names are invalid resolution inputs and must fail closed. When an installed capability plugin is not activated, the host must not import that package. An external capability provider must not run during a maintenance operation. Optional Jev must be absent from the default CLI, MCP, and runtime dependency graphs. An SDK-only third-party plugin must be allowed through the host capability seam as a provider operation. An external semantic classifier must be allowed only for kb_semantic_advisor, kb_compile_intent, and kb_plan_bootstrap.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 24476b7e950128f00ecbcca2d30a17418e478db769f9b69c216a3d10f9aab81b
semantic_inventory:
  - claim_key: CLAIM-BE91D78C76F5AED6
    claim_text: Undeclared, path, and global plugin package names are invalid resolution inputs and must fail closed
    role: normative
    status: modeled
    span:
      start: 0
      end: 100
  - claim_key: CLAIM-63A77AF6D21E6F55
    claim_text: When an installed capability plugin is not activated, the host must not import that package
    role: condition
    status: modeled
    span:
      start: 102
      end: 193
  - claim_key: CLAIM-C279637CDAEEACFF
    claim_text: An external capability provider must not run during a maintenance operation
    role: normative
    status: modeled
    span:
      start: 195
      end: 270
  - claim_key: CLAIM-0B24DE1EDE8B627D
    claim_text: Optional Jev must be absent from the default CLI, MCP, and runtime dependency graphs
    role: normative
    status: modeled
    span:
      start: 272
      end: 356
  - claim_key: CLAIM-C47734A6D89B02CA
    claim_text: An SDK-only third-party plugin must be allowed through the host capability seam as a provider operation
    role: normative
    status: modeled
    span:
      start: 358
      end: 461
  - claim_key: CLAIM-D7D6261BEDB23C2C
    claim_text: An external semantic classifier must be allowed only for kb_semantic_advisor, kb_compile_intent, and kb_plan_bootstrap
    role: normative
    status: modeled
    span:
      start: 463
      end: 581
logic_claims:
  - CLAIM-BE91D78C76F5AED6
  - CLAIM-63A77AF6D21E6F55
  - CLAIM-C279637CDAEEACFF
  - CLAIM-0B24DE1EDE8B627D
  - CLAIM-C47734A6D89B02CA
  - CLAIM-D7D6261BEDB23C2C
id: REQ-capability-plugin-observable-behavior-v2
type: req
---
Undeclared, path, and global plugin package names are invalid resolution inputs and must fail closed. When an installed capability plugin is not activated, the host must not import that package. An external capability provider must not run during a maintenance operation. Optional Jev must be absent from the default CLI, MCP, and runtime dependency graphs. An SDK-only third-party plugin must be allowed through the host capability seam as a provider operation. An external semantic classifier must be allowed only for kb_semantic_advisor, kb_compile_intent, and kb_plan_bootstrap.

## Why this changed

Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap while keeping plans deterministic and read-only and preserving fail-closed package loading. The first version had no end-to-end proof of activation, rejection, mode and fallback. This requirement states the behavior a user can observe, so it could be proved through a real install. Maintenance paths stay builtin-only so checks stay deterministic. Source: Commit "prove observable plugin behavior and configure Jev from the environment"; ADR "Builtin semantics".

## Context

Maintainer instructed to supersede the rule and allow offline capability providers in kb_plan_bootstrap while keeping plans deterministic and read-only and preserving fail-closed package loading. The first version had no end-to-end proof of activation, rejection, mode and fallback. This requirement states the behavior a user can observe, so it could be proved through a real install. Maintenance paths stay builtin-only so checks stay deterministic. Source: Commit "prove observable plugin behavior and configure Jev from the environment"; ADR "Builtin semantics".

## Source

> Supersede/update them: allow offline (network: false) capability providers in kb_plan_bootstrap so plans stay deterministic and read-only.
