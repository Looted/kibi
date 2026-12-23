---
title: The boundary holds no forbidden import or dependency
status: active
fact_kind: property_value
subject_key: kibi.runtime.package_boundary
property_key: kibi.runtime.package_boundary.forbidden_imports
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-22T23:53:03.938Z'
id: FACT-PROP-runtime-package-boundary-forbidden-imports
type: fact
claim_key: CLAIM-77D8BB159D60BF49
claim_text: Source files of @getkibi/runtime must not import CLI command modules, and @getkibi/mcp must not declare or import @getkibi/cli
---
The number of CLI command imports in the runtime sources, and of CLI imports or dependencies in the MCP package, is zero.