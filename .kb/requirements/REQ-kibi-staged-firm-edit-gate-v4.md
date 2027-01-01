---
title: Staged firm edits need a review, including import swaps
status: open
priority: must
required_evidence: tested
firmness: firm
tags:
  - firmness
  - check
  - umbrella
origin:
  kind: human
  approved_by: Piotr
  ref: Piotr chose "Approve as worded" on the decision card "Approve the firm-rule wording for import changes in the commit check?", 2026-12-31T22:05:41Z. Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335 ("Skip review for comment-only edits in every language ... It only extends what already works for // comments"). Piotr chose "Yes, plain block comments too" on the card "Should plain one-line block comments like /* note */ also skip review?", 2026-12-31T17:31:09Z.
  recorded_at: '2026-12-31T22:08:37Z'
semantic_clauses:
  - Apart from the exceptions below, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol
  - kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed
  - A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword
  - documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code
  - kibi check --staged must also treat a JS or TS declaration as edited when the change binds a value name the declaration uses to another module or export, unless the base file declared that name itself (a move)
  - A keeps receipt then counts only if it carries the current imports hash
  - For a record that stands for a whole JS or TS file, a change that only reorders imports, or adds or removes imports nothing in the file uses, with side-effect imports unchanged, is not an edit of firm code
  - A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
  - Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
  - except that a symbol with an open assumption for the requirement passes with a warning in every state
semantic_text: Apart from the exceptions below, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed. A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword; documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code. kibi check --staged must also treat a JS or TS declaration as edited when the change binds a value name the declaration uses to another module or export, unless the base file declared that name itself (a move). A keeps receipt then counts only if it carries the current imports hash. For a record that stands for a whole JS or TS file, a change that only reorders imports, or adds or removes imports nothing in the file uses, with side-effect imports unchanged, is not an edit of firm code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs. Swapping a value import changed what a firm function did with no line inside it changed, and the gate did not ask; reordering or adding unused imports in a file-level record asked for a review although nothing it does changed (issue 1336). A move of a local declaration into an import is not a swap, because editing that local helper never asked either.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d473541a35d6e553542efe64ac4edccd1233d6ce1d9e5c78806f243386e36ef0
semantic_inventory:
  - claim_key: CLAIM-2306FC1BBC4C87CA
    claim_text: Apart from the exceptions below, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol
    role: exception
    status: modeled
    span:
      start: 0
      end: 209
  - claim_key: CLAIM-0972E24B08A2DEC8
    claim_text: kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed
    role: normative
    status: modeled
    span:
      start: 211
      end: 408
  - claim_key: CLAIM-F272F50F19480AF7
    claim_text: A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword
    role: normative
    status: modeled
    span:
      start: 410
      end: 606
  - claim_key: CLAIM-E4F22F2E67862675
    claim_text: documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code
    role: normative
    status: modeled
    span:
      start: 608
      end: 734
  - claim_key: CLAIM-9255262BEAB03A1D
    claim_text: kibi check --staged must also treat a JS or TS declaration as edited when the change binds a value name the declaration uses to another module or export, unless the base file declared that name itself (a move)
    role: exception
    status: modeled
    span:
      start: 736
      end: 945
  - claim_key: CLAIM-8688081821573B15
    claim_text: A keeps receipt then counts only if it carries the current imports hash
    role: normative
    status: modeled
    span:
      start: 947
      end: 1018
  - claim_key: CLAIM-ECA9A68B4C00D305
    claim_text: For a record that stands for a whole JS or TS file, a change that only reorders imports, or adds or removes imports nothing in the file uses, with side-effect imports unchanged, is not an edit of firm code
    role: descriptive
    status: modeled
    span:
      start: 1020
      end: 1225
  - claim_key: CLAIM-183845E02EEEB5D8
    claim_text: A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
    role: exception
    status: modeled
    span:
      start: 1227
      end: 1411
  - claim_key: CLAIM-48F403C837AE3C32
    claim_text: Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
    role: normative
    status: modeled
    span:
      start: 1413
      end: 1547
  - claim_key: CLAIM-92C0CC5B96169A4E
    claim_text: except that a symbol with an open assumption for the requirement passes with a warning in every state
    role: exception
    status: modeled
    span:
      start: 1549
      end: 1650
logic_claims:
  - CLAIM-2306FC1BBC4C87CA
  - CLAIM-0972E24B08A2DEC8
  - CLAIM-F272F50F19480AF7
  - CLAIM-E4F22F2E67862675
  - CLAIM-9255262BEAB03A1D
  - CLAIM-8688081821573B15
  - CLAIM-ECA9A68B4C00D305
  - CLAIM-183845E02EEEB5D8
  - CLAIM-48F403C837AE3C32
  - CLAIM-92C0CC5B96169A4E
id: REQ-kibi-staged-firm-edit-gate-v4
type: req
approval_ref: Piotr answered "Yes." on 2027-01-01T09:41:23Z when asked to rename this rule's title to "Staged firm edits need a review, including import swaps".
---
Apart from the exceptions below, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed. A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword; documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code. kibi check --staged must also treat a JS or TS declaration as edited when the change binds a value name the declaration uses to another module or export, unless the base file declared that name itself (a move). A keeps receipt then counts only if it carries the current imports hash. For a record that stands for a whole JS or TS file, a change that only reorders imports, or adds or removes imports nothing in the file uses, with side-effect imports unchanged, is not an edit of firm code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs. Swapping a value import changed what a firm function did with no line inside it changed, and the gate did not ask; reordering or adding unused imports in a file-level record asked for a review although nothing it does changed (issue 1336). A move of a local declaration into an import is not a swap, because editing that local helper never asked either.

## Why this changed

The person asked that comment-only edits need no review in every language Kibi reads, not only in JavaScript and TypeScript, and then that plain one-line block comments skip the review too.

## Source

> Piotr chose "Approve as worded" on the decision card "Approve the firm-rule wording for import changes in the commit check?", 2026-12-31T22:05:41Z. Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335 ("Skip review for comment-only edits in every language ... It only extends what already works for // comments"). Piotr chose "Yes, plain block comments too" on the card "Should plain one-line block comments like /* note */ also skip review?", 2026-12-31T17:31:09Z.
