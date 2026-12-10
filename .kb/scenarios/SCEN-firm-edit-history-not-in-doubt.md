---
title: 'Not in doubt: the firm-edit note cites the commit behind the edited lines'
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
Given a firm requirement that is not in doubt, and a file implementing it that no commit has changed since the requirement was recorded, when an edit of that file is reviewed, then the pre-edit note follows the requirement's statement with a line giving the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, says the code has not drifted from the record, and says the agent must ask the person, naming that commit, before changing that behaviour. That commit is the newest of up to twenty commits on those lines that is more than formatting, preferring one whose changed lines share a term with the requirement's statement, else the newest non-formatting one, else the last commit. When the last commit that touched those lines is a different one, the line names it too. A later commit that touched only other lines of the file is not the one named. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. packages/agent-core/tests/decision-guard.test.ts (code history of a requirement that is not in doubt) and packages/agent-core/tests/code-drift.test.ts exercise it.