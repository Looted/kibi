---
title: A package without its bundle patch row
status: active
fact_kind: property_value
subject_key: kibi.dsh_package
property_key: ships_bundle_patch
value_bool: false
value_type: bool
operator: eq
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:15.823Z'
id: FACT-NEG-dsh-ships-no-patch
type: fact
---
Opposing assumption for the negative scenario of REQ-dsh-plugin-package: it assumes the value of kibi.dsh_package.ships_bundle_patch that REQ-dsh-plugin-package forbids.
