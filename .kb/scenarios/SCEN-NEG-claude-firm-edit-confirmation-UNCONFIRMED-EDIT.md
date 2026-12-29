---
title: An edit inside a firm requirement's symbol is not let through without a warning, and is not put to the person
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-10-29T20:53:13.921Z'
id: SCEN-NEG-claude-firm-edit-confirmation-UNCONFIRMED-EDIT
type: scenario
---
Given a symbol that implements a current firm requirement, when the agent issues an Edit that changes it, then the kibi-claude PreToolUse hook does not let the edit through silently: its additionalContext warns the agent, naming the symbol and the requirement. It does not answer with a permissionDecision, so nobody is asked and an unattended session keeps running; kibi check --staged blocks the commit instead unless an open assumption covers that requirement and symbol.

This is the failure side of the firm edit warning. packages/claude/tests/hook-runner.test.ts "an edit inside a firm requirement's symbol warns the agent and asks nobody" exercises it.