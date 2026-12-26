---
title: A package that states no supported dsh releases
status: active
fact_kind: property_value
subject_key: kibi.dsh_package
property_key: declares_supported_dsh_releases
value_bool: false
value_type: bool
operator: eq
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:25.275Z'
id: FACT-NEG-dsh-hides-releases
type: fact
---
Opposing assumption for the negative scenario of REQ-dsh-plugin-package: it assumes the value of kibi.dsh_package.declares_supported_dsh_releases that REQ-dsh-plugin-package forbids.
