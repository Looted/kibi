---
title: 'Not in doubt: the firm-edit note states the file''s history'
status: active
expects: success
priority: should
tags:
  - firmness
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-09T19:30:58.532Z'
id: SCEN-firm-edit-history-not-in-doubt
type: scenario
---
Given a firm requirement that is not in doubt, and a file implementing it whose last commit is dated before the requirement was recorded with no later commit changing it, when an edit of that file is reviewed, then the pre-edit note follows the requirement's statement with a line giving that commit, its subject and date and the date the requirement was recorded, and says the code has not drifted from the record. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. packages/agent-core/tests/decision-guard.test.ts (code history of a requirement that is not in doubt) exercises it.
