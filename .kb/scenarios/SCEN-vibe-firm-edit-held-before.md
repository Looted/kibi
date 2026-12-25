---
title: The Vibe pre_tool hook holds an edit of firm code once before it lands
status: active
expects: success
priority: should
tags:
  - vibe
  - hooks
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-03T16:27:32.307Z'
id: SCEN-vibe-firm-edit-held-before
type: scenario
---
Given a Kibi workspace in Mistral Vibe and code that implements a current firm requirement, when the agent edits that code, then the kibi-vibe pre_tool hook denies the edit, naming the requirement and giving its statement and the kb_review_firm_edit input, so the agent decides keeps, changes, contradicted or assumption before writing; a keeps receipt or an assumption recorded after the denial lets the retry of the same edit through in that session. Reads, .kb files and KIBI_CONFIRM_FIRM_EDITS=0 are not held. packages/vibe/tests/guard.test.ts exercises it.