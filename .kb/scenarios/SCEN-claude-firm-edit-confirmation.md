---
title: An agent edits code that a firm requirement governs
status: active
priority: must
tags:
  - hooks
  - claude-code
  - firmness
origin:
  kind: agent
  recorded_at: '2026-10-14T16:57:09.022Z'
id: SCEN-claude-firm-edit-confirmation
type: scenario
---
Given computeTotal implements the firm requirement "Checkout totals round to cents", when an agent is about to edit a line inside computeTotal, then the kibi-claude PreToolUse hook lets the call run without a permission prompt and gives the agent a warning naming computeTotal and the requirement, saying the commit gate blocks the commit until computeTotal has a current keeps receipt, unless an open assumption covers that requirement and computeTotal. Once that edit lands, a later edit of the same requirement's code in that session gets no warning; an edit that did not land is warned about again. An edit in a symbol that implements only a superseded or agent-written requirement, or with KIBI_CONFIRM_FIRM_EDITS=0, gets no warning.