---
title: kibi check --staged blocks an edit of firm code until it keeps the rule or an open assumption covers it
status: closed
priority: must
required_evidence: tested
semantic_text: Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 763c2975f082c3247b290083b50335314943c8866269c197fd18e7670039ceb0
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
  - claim_key: CLAIM-183845E02EEEB5D8
    claim_text: A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
    role: exception
    status: modeled
    span:
      start: 651
      end: 835
  - claim_key: CLAIM-48F403C837AE3C32
    claim_text: Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
    role: normative
    status: modeled
    span:
      start: 837
      end: 971
  - claim_key: CLAIM-92C0CC5B96169A4E
    claim_text: except that a symbol with an open assumption for the requirement passes with a warning in every state
    role: exception
    status: modeled
    span:
      start: 973
      end: 1074
logic_claims:
  - CLAIM-15DD24ABFF30791A
  - CLAIM-ED1A1FDE418618E3
  - CLAIM-2E0D9EE8FBD9DE5B
  - CLAIM-183845E02EEEB5D8
  - CLAIM-48F403C837AE3C32
  - CLAIM-92C0CC5B96169A4E
id: REQ-kibi-staged-firm-edit-gate-v3
type: req
semantic_clauses:
  - Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed
  - A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword
  - block comments, documentation comments, decorators and comments before the file's first declaration are always code
  - A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol
  - Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through
  - except that a symbol with an open assumption for the requirement passes with a warning in every state
tags:
  - check
  - firmness
  - historical-status:superseded
---
Apart from the exception in the next sentence, kibi check --staged must block a staged change inside a symbol that implements a current firm requirement unless a matching keeps receipt exists for that requirement and symbol. kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed. A line comment is plain only when it is `//` followed by a space and prose with no directive punctuation or tool keyword; block comments, documentation comments, decorators and comments before the file's first declaration are always code. A changes verdict must keep the change blocked until the requirement is superseded with the person's words in origin.ref, unless an open assumption for the requirement names the symbol. Of the firm-edit review states missing, kept, changes, statement-changed and code-changed, only kept shall let a staged change through, except that a symbol with an open assumption for the requirement passes with a warning in every state.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." A requirement id renamed inside a line comment blocked the commit although the code did not change; the owner asked that comment-only edits need no firmness check unless the comment is a decorator or documentation, and chose the strict rule that skips only plain prose line comments. A firm rule was guarded only by a hook notice, so an agent on any host could commit an edit that broke it; the commit gate is the one check every host runs.

## Why this changed

The person approved that the commit check warns, not blocks, when the change carries an open assumption for that requirement and symbol, so that unattended work is not stopped; the decision is made before the pull request.
