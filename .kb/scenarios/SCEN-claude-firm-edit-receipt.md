---
title: Claude Code silences the warning only for the retry of an edit it warned about on a keeps receipt
status: active
priority: must
expects: success
tags:
  - hooks
  - claude-code
  - firmness
origin:
  kind: agent
  recorded_at: '2026-11-16T07:02:46.971Z'
id: SCEN-claude-firm-edit-receipt
type: scenario
---
Given computeTotal implements the firm requirement "Totals round half up to two decimals.", when the agent edits computeTotal, the kibi-claude PreToolUse hook warns the agent. When the edit did not land and the agent records a keeps receipt for computeTotal with kibi review-firm-edit, the retried edit gets no warning. A keeps receipt recorded before the session warned, such as one committed in an earlier session, does not silence it: a new session editing computeTotal is warned again. Once the code or the statement changes, the receipt lapses.