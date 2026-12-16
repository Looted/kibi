---
title: kibi check --staged blocks an edit of firm code until the agent records that it keeps the rule, but not a change of plain line comments
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - firmness
  - check
semantic_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through.
origin:
  kind: human
  ref: 'For item 2, comments only should definitely not cause a requirement firmness check - unless they''re decorators or doc generation comments. Any way to make this work without breaking comments as DSL for something? Then, on the strict fail-closed review of that item: Do them as suggested'
  approved_by: maintainer
  recorded_at: '2026-12-16T13:31:58.098Z'
rationale: A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2b24cdd35cd04e52f910d4bd4a3b42954c60033862cb29a25dfa331f919ce3a5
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
  - claim_key: CLAIM-48F403C837AE3C32
    claim_text: Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
    role: normative
    status: modeled
    span:
      start: 773
      end: 907
logic_claims:
  - CLAIM-15DD24ABFF30791A
  - CLAIM-ED1A1FDE418618E3
  - CLAIM-2E0D9EE8FBD9DE5B
  - CLAIM-A597B3BE1538802A
  - CLAIM-48F403C837AE3C32
id: REQ-kibi-staged-firm-edit-gate-v2
type: req
---
Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through.

## Context

A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.

## Why this changed

The maintainer asked that comment-only edits need no firmness check unless they are decorators or documentation comments, and chose the strict variant that leaves out only plain line comments, so a requirement id renamed inside a prose comment no longer needs a receipt while every directive, block and documentation comment still does.

## Source

> For item 2, comments only should definitely not cause a requirement firmness check - unless they're decorators or doc generation comments. Any way to make this work without breaking comments as DSL for something?
