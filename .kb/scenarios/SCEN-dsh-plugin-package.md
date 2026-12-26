---
title: dsh installs the package as a bundle
status: active
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:38:29.813Z'
id: SCEN-dsh-plugin-package
type: scenario
expects: success
---
Given the packages/dsh directory, when dsh reads its manifest to install it, then the bundle patch adds one plugin row named after the package, the published files hold the built plugin, the patch and the skills, and engines.dsh and every dsh peer dependency state the same supported range.
