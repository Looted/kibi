---
title: kibi check --staged blocks an edit of firm code until the agent records that it keeps the rule, but not a change of plain line comments
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - firmness
  - check
semantic_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state but changes.
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr chose "Commit passes, merge waits for you" on the card "If an agent assumes the contested change overnight, where should Kibi stop it?", and approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"): "edits, commits, merges on other branches and pushes to other branches are never refused for one". The exception added here applies those words to this rule; this exact sentence was not shown to him separately.'
  recorded_at: '2026-12-25T13:36:56.898Z'
rationale: A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 78835e54e31ee6fdc358cff2a869ceccf798d8393a3c2c7fa202be60f939b4b9
semantic_inventory:
  - claim_key: CLAIM-15DD24ABFF30791A
    claim_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed
    role: exception
    status: modeled
    span:
      start: 0
      end: 410
  - claim_key: CLAIM-ED1A1FDE418618E3
    claim_text: A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword
    role: normative
    status: modeled
    span:
      start: 412
      end: 532
  - claim_key: CLAIM-2E0D9EE8FBD9DE5B
    claim_text: block comments, documentation comments, decorators and comments before the file's first declaration are always code
    role: normative
    status: modeled
    span:
      start: 534
      end: 649
  - claim_key: CLAIM-A597B3BE1538802A
    claim_text: A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref
    role: normative
    status: modeled
    span:
      start: 651
      end: 771
  - claim_key: CLAIM-0CB4821C563CE4EF
    claim_text: Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state but changes
    role: exception
    status: modeled
    span:
      start: 773
      end: 1022
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-15DD24ABFF30791A
  - CLAIM-ED1A1FDE418618E3
  - CLAIM-2E0D9EE8FBD9DE5B
  - CLAIM-A597B3BE1538802A
  - CLAIM-0CB4821C563CE4EF
id: REQ-kibi-staged-firm-edit-gate-v2
type: req
---
Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state but changes.

## Context

A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.

## Source

> For item 2, comments only should definitely not cause a requirement firmness check - unless they're decorators or doc generation comments. Any way to make this work without breaking comments as DSL for something?

## Why this changed

Piotr chose that a commit made on an assumption passes and that the merge waits for him, so the commit gate cannot demand a keeps receipt for that symbol.