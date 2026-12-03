---
title: A read, a .kb file or KIBI_CONFIRM_FIRM_EDITS=0 is not held
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-03T16:34:21.968Z'
id: SCEN-NEG-vibe-firm-edit-held-before-PASS
type: scenario
---
Given a Kibi workspace in Mistral Vibe and code that implements a current firm requirement, when the agent reads that code, edits a .kb file, or edits the code with KIBI_CONFIRM_FIRM_EDITS=0, then the kibi-vibe pre_tool hook lets the call run without a denial. packages/vibe/tests/guard.test.mjs exercises it.