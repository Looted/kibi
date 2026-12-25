---
title: Installing the package gives Pi the extension and the skills
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T02:33:41.865Z'
id: SCEN-pi-package-contract
type: scenario
---
Given the packages/pi directory, when its manifest and skills are read, then it is marked as a Pi package, names the extension and the skills directory, and the skills directory mirrors the canonical Kibi skills.