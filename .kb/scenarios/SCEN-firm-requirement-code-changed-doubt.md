---
title: A firm requirement whose code changed after the change it records is shown in doubt
status: active
expects: success
priority: should
tags:
  - firmness
  - hooks
  - search
origin:
  kind: agent
  recorded_at: '2026-12-03T16:27:31.228Z'
id: SCEN-firm-requirement-code-changed-doubt
type: scenario
---
Given a current firm requirement whose origin cites pull request #10, and code that implements it which a later behaviour commit (#11, with a changeset) changed, when an agent searches the KB, reads or edits that code, or is asked for a firm-edit review, then Kibi shows the requirement in doubt: its code changed after the change it records, naming the newest such commit and its changeset, and says it is not support for a change. A chore or other no-behaviour commit does not count; a requirement citing nothing is anchored on the commit that added it; a holds verdict recorded after the change clears the doubt. packages/agent-core/tests/code-drift.test.ts exercises it.