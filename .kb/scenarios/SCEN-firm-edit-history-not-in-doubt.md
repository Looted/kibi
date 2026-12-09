---
title: 'Not in doubt: the firm-edit note states the history of the edited lines'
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
Given a firm requirement that is not in doubt, and a file implementing it that no commit has changed since the requirement was recorded, when an edit of that file is reviewed, then the pre-edit note follows the requirement's statement with a line giving the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, says the code has not drifted from the record, and says the agent must ask the person, naming that commit, before changing that behaviour. A later commit that touched only other lines of the file is not the one named. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. packages/agent-core/tests/decision-guard.test.ts (code history of a requirement that is not in doubt) exercises it.
