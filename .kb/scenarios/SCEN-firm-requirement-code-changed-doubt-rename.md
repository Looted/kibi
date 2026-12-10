---
title: A commit that only renames identifiers does not put a firm requirement in doubt
status: active
expects: success
priority: should
tags:
  - firmness
  - hooks
  - search
origin:
  kind: agent
  recorded_at: '2026-12-10T16:23:20.013Z'
id: SCEN-firm-requirement-code-changed-doubt-rename
type: scenario
---
Given a current firm requirement whose origin cites pull request #10, and code that implements it which a later commit (#11) only renames: a function and a helper it calls are written under new names and every line that mentions them follows, and nothing else in the implementing code changes. When an agent searches the KB, reads or edits that code, or is asked for a firm-edit review, then Kibi shows the requirement without a doubt, as it does before the commit. A commit that renames and also changes anything else in that code is still named as the newest change, and so is an earlier commit that changed the behaviour.

The rename detection pairs old and new names the way `kibi sync` does when it moves a symbol link to a renamed function, and also covers helpers renamed inside the same commit and in other files it touches. packages/agent-core/tests/code-drift.test.ts exercises it.
