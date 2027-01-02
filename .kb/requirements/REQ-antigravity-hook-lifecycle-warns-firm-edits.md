---
title: In an opted-in Kibi workspace, kibi-antigravity hooks must parse Antigravity protojson payloads, inject the session brief and queued progressive-disclosure file snippets on PreInvocation, warn the agent without asking the person before an edit of code that implements a firm requirement, and remind once at stop about unchecked source edits
status: open
firmness: default
priority: must
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer, 2026-12-18: "The agent should generally warned when doing something like this, and only commit gate should block it. Otherwise I cannot leave a session overnight."'
  approved_by: maintainer
  recorded_at: '2026-12-18T16:33:21.907Z'
tags:
  - antigravity
  - hooks
  - progressive-disclosure
rationale: The maintainer asked that the agent be warned and only the commit gate block an edit of firm code, because a permission prompt for it stops a session nobody is watching, so it cannot be left to run overnight. Antigravity requires an explicit decision from PreToolUse hooks and delivers model context through PreInvocation injectSteps, so Kibi hooks must handle progressive-disclosure snippets, firm-edit warnings, stop reminders, and safe non-Kibi permission scoping.
semantic_text: In an opted-in Kibi workspace, kibi-antigravity hooks must parse Antigravity protojson payloads, inject the session brief and queued progressive-disclosure file snippets on PreInvocation, warn the agent without asking the person before an edit of code that implements a firm requirement, and remind once at stop about unchecked source edits. Outside a Kibi workspace, kibi-antigravity hooks must remain silent and must not auto-approve mutating or shell tool calls.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 414ca7c80600c33862e07a545f231f744988c8fecbdb119f14981d89f3bf095f
semantic_inventory:
  - claim_key: CLAIM-E4843C58C6B418F2
    claim_text: In an opted-in Kibi workspace, kibi-antigravity hooks must parse Antigravity protojson payloads, inject the session brief and queued progressive-disclosure file snippets on PreInvocation, warn the agent without asking the person before an edit of code that implements a firm requirement, and remind once at stop about unchecked source edits
    role: normative
    status: modeled
    span:
      start: 0
      end: 340
  - claim_key: CLAIM-515D5A82192BFC40
    claim_text: Outside a Kibi workspace, kibi-antigravity hooks must remain silent and must not auto-approve mutating or shell tool calls
    role: normative
    status: modeled
    span:
      start: 342
      end: 464
logic_claims:
  - CLAIM-E4843C58C6B418F2
  - CLAIM-515D5A82192BFC40
id: REQ-antigravity-hook-lifecycle-warns-firm-edits
type: req
---
In an opted-in Kibi workspace, kibi-antigravity hooks must parse Antigravity protojson payloads, inject the session brief and queued progressive-disclosure file snippets on PreInvocation, warn the agent without asking the person before an edit of code that implements a firm requirement, and remind once at stop about unchecked source edits. Outside a Kibi workspace, kibi-antigravity hooks must remain silent and must not auto-approve mutating or shell tool calls.

## Why this changed

The maintainer asked that the agent be warned and only the commit gate block an edit of firm code, because a permission prompt for it stops a session nobody is watching, so it cannot be left to run overnight. Antigravity requires an explicit decision from PreToolUse hooks and delivers model context through PreInvocation injectSteps, so Kibi hooks must handle progressive-disclosure snippets, firm-edit warnings, stop reminders, and safe non-Kibi permission scoping.

## Context

The maintainer asked that the agent be warned and only the commit gate block an edit of firm code, because a permission prompt for it stops a session nobody is watching, so it cannot be left to run overnight. Antigravity requires an explicit decision from PreToolUse hooks and delivers model context through PreInvocation injectSteps, so Kibi hooks must handle progressive-disclosure snippets, firm-edit warnings, stop reminders, and safe non-Kibi permission scoping.

## Source

> Maintainer, 2026-12-18: "The agent should generally warned when doing something like this, and only commit gate should block it. Otherwise I cannot leave a session overnight."
