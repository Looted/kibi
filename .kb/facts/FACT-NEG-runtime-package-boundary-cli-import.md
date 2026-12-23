---
title: A module holds a forbidden CLI import
status: active
fact_kind: property_value
subject_key: kibi.runtime.package_boundary
property_key: kibi.runtime.package_boundary.forbidden_imports
operator: gt
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-23T00:46:56.029Z'
id: FACT-NEG-runtime-package-boundary-cli-import
type: fact
---
A module under check imports the CLI package, so the number of forbidden imports is above zero.