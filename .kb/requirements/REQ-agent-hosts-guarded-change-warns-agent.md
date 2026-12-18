---
title: The hook of every host must warn the agent when a tool call changes the Kibi level or lowers a…
status: open
firmness: firm
priority: must
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T18:23:34.914Z'
tags:
  - levels
  - umbrella
rationale: The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this). Approved statements 11 (the level) and 12 (required_evidence) are recorded by the hook that enforces them, one requirement per kind of hook, with the approved wording for each host. Codex, Cursor and ZCode cannot prompt the person from a hook, so they tell the agent to ask; OpenCode can only stop a call, so it stops the first try. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this). Approved statements 11 (the level) and 12 (required_evidence) are recorded by the hook that enforces them, one requirement per kind of hook, with the approved wording for each host. Vibe has no pre-tool hook, so it tells the agent after the change.
semantic_text: The hook of every host must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning must say the change is the person's decision and the commit is blocked until they approve it at signoff. No host's hook may ask the person, deny the call or stop it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4628632022736b0dc264b3e928ef14abd3f663c1853f33bf798a867e9dab90e7
semantic_inventory:
  - claim_key: CLAIM-13A9F02186A7978F
    claim_text: The hook of every host must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence
    role: normative
    status: modeled
    span:
      start: 0
      end: 126
  - claim_key: CLAIM-AA7F721091541C91
    claim_text: The warning must say the change is the person's decision and the commit is blocked until they approve it at signoff
    role: normative
    status: modeled
    span:
      start: 128
      end: 243
  - claim_key: CLAIM-D19186156549DA2F
    claim_text: No host's hook may ask the person, deny the call or stop it
    role: descriptive
    status: modeled
    span:
      start: 245
      end: 304
logic_claims:
  - CLAIM-13A9F02186A7978F
  - CLAIM-AA7F721091541C91
  - CLAIM-D19186156549DA2F
id: REQ-agent-hosts-guarded-change-warns-agent
type: req
approval_ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
---
The hook of every host must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning must say the change is the person's decision and the commit is blocked until they approve it at signoff. No host's hook may ask the person, deny the call or stop it.

## Why this changed

The maintainer chose to warn the agent during work and gate the commit, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this). Approved statements 11 (the level) and 12 (required_evidence) are recorded by the hook that enforces them, one requirement per kind of hook, with the approved wording for each host. Claude Code and Antigravity can show the person a permission prompt, so they ask.

## Context

The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this). Approved statements 11 (the level) and 12 (required_evidence) are recorded by the hook that enforces them, one requirement per kind of hook, with the approved wording for each host. Codex, Cursor and ZCode cannot prompt the person from a hook, so they tell the agent to ask; OpenCode can only stop a call, so it stops the first try. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this). Approved statements 11 (the level) and 12 (required_evidence) are recorded by the hook that enforces them, one requirement per kind of hook, with the approved wording for each host. Vibe has no pre-tool hook, so it tells the agent after the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."
