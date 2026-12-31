---
title: kibi check --staged blocks an edit of firm code until it keeps the rule or an open assumption covers it
status: open
priority: must
required_evidence: tested
firmness: firm
tags:
  - firmness
  - check
origin:
  kind: human
  approved_by: Piotr
  ref: Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335 ("Skip review for comment-only edits in every language ... It only extends what already works for // comments"). Piotr chose "Yes, plain block comments too" on the card "Should plain one-line block comments like /* note */ also skip review?", 2026-12-31T17:31:09Z.
  recorded_at: '2026-12-31T17:31:09Z'
semantic_clauses:
  - Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed
  - A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword
  - documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code
  - A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
  - Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
  - except that a symbol with an open assumption for the requirement passes with a warning in every state
semantic_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed. A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword; documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ebb2a6ea64affc76c48b2cb56288b781f51abfa1a9b2bf4f59cd2fb4440f3b22
semantic_inventory:
  - claim_key: CLAIM-92D4BACD3847B4AC
    claim_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed
    role: exception
    status: modeled
    span:
      start: 0
      end: 422
  - claim_key: CLAIM-F272F50F19480AF7
    claim_text: A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword
    role: normative
    status: modeled
    span:
      start: 424
      end: 620
  - claim_key: CLAIM-E4F22F2E67862675
    claim_text: documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code
    role: normative
    status: modeled
    span:
      start: 622
      end: 748
  - claim_key: CLAIM-183845E02EEEB5D8
    claim_text: A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
    role: exception
    status: modeled
    span:
      start: 750
      end: 934
  - claim_key: CLAIM-48F403C837AE3C32
    claim_text: Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
    role: normative
    status: modeled
    span:
      start: 936
      end: 1070
  - claim_key: CLAIM-92C0CC5B96169A4E
    claim_text: except that a symbol with an open assumption for the requirement passes with a warning in every state
    role: exception
    status: modeled
    span:
      start: 1072
      end: 1173
logic_claims:
  - CLAIM-92D4BACD3847B4AC
  - CLAIM-F272F50F19480AF7
  - CLAIM-E4F22F2E67862675
  - CLAIM-183845E02EEEB5D8
  - CLAIM-48F403C837AE3C32
  - CLAIM-92C0CC5B96169A4E
id: REQ-kibi-staged-firm-edit-gate-v4
type: req
---
Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol's code in any language Kibi reads as an edit of firm code when the symbol's code is the same before and after with plain comments removed. A comment is plain only when it is a line comment, or a block comment that opens and closes on one line, whose marker is followed by a space and prose with no directive punctuation or tool keyword; documentation comments, multi-line block comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.

## Why this changed

The person asked that comment-only edits need no review in every language Kibi reads, not only in JavaScript and TypeScript, and then that plain one-line block comments skip the review too.

## Source

> Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335 ("Skip review for comment-only edits in every language ... It only extends what already works for // comments"). Piotr chose "Yes, plain block comments too" on the card "Should plain one-line block comments like /* note */ also skip review?", 2026-12-31T17:31:09Z.
