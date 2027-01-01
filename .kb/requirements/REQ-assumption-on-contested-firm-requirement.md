---
title: An agent goes ahead on a contested firm requirement as an assumption the person decides before the pull request
status: open
priority: must
firmness: firm
required_evidence: tested
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr chose "Amend the parent too" on the decision card "Apply the same ''when a commit holds it'' amendment to the parent assumption rule?", 2026-12-31T22:05:44Z, for the added words "when a commit holds it". Before that: Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z; the added words are the amended wording shown in the decisions file of 2026-12-26. Before that: Piotr approved this statement as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z. His words: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
  recorded_at: '2026-12-31T22:05:44Z'
tags:
  - firmness
  - hooks
  - check
  - signoff
  - umbrella
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_text: "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, when a commit holds it, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back. An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead. While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back. Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open. These are the only refusals an open assumption causes: edits, commits, merges on other branches and pushes to other branches are never refused for one. Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open, and kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it. An assumption closes when the person's words confirm it (a holds verdict, or a requirement that supersedes the record) or when the work it names is reversed. Every finding that blocks on an open assumption must list each one with its question in plain words, and in CI it must also write them to the job summary and as error annotations."
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a9e25c2f269ecb12c6da89f87d132aa11930366e6df74b0c1c69740856b6644a
semantic_inventory:
  - claim_key: CLAIM-C12DF316E78FA0AA
    claim_text: "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change"
    role: condition
    status: modeled
    span:
      start: 0
      end: 327
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-CA4BF30A141DB8BB
    claim_text: It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, when a commit holds it, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back
    role: normative
    status: modeled
    span:
      start: 329
      end: 604
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-8080C3F6EA5AE9A5
    claim_text: An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch
    role: normative
    status: modeled
    span:
      start: 606
      end: 903
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-1248F6242C7F2450
    claim_text: the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead
    role: normative
    status: modeled
    span:
      start: 908
      end: 1038
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-82778D58531D37C7
    claim_text: While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back
    role: normative
    status: modeled
    span:
      start: 1040
      end: 1290
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-D8D334B9EEF09765
    claim_text: Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open
    role: normative
    status: modeled
    span:
      start: 1292
      end: 1408
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-EC681455A5394264
    claim_text: 'These are the only refusals an open assumption causes: edits, commits, merges on other branches and pushes to other branches are never refused for one'
    role: descriptive
    status: modeled
    span:
      start: 1410
      end: 1560
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-6936141D13BA2ABB
    claim_text: Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open
    role: normative
    status: modeled
    span:
      start: 1562
      end: 1673
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-F1598972425BF356
    claim_text: kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it
    role: normative
    status: modeled
    span:
      start: 1679
      end: 1781
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-0C50A3F492347504
    claim_text: An assumption closes when the person's words confirm it (a holds verdict, or a requirement that supersedes the record) or when the work it names is reversed
    role: normative
    status: modeled
    span:
      start: 1783
      end: 1939
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-053FF8708DF4944A
    claim_text: Every finding that blocks on an open assumption must list each one with its question in plain words
    role: normative
    status: modeled
    span:
      start: 1941
      end: 2040
    subjects:
      - kibi.assumption
  - claim_key: CLAIM-399A2317E71F922B
    claim_text: in CI it must also write them to the job summary and as error annotations
    role: normative
    status: modeled
    span:
      start: 2046
      end: 2119
    subjects:
      - kibi.assumption
logic_claims:
  - CLAIM-C12DF316E78FA0AA
  - CLAIM-CA4BF30A141DB8BB
  - CLAIM-8080C3F6EA5AE9A5
  - CLAIM-1248F6242C7F2450
  - CLAIM-82778D58531D37C7
  - CLAIM-D8D334B9EEF09765
  - CLAIM-EC681455A5394264
  - CLAIM-6936141D13BA2ABB
  - CLAIM-F1598972425BF356
  - CLAIM-0C50A3F492347504
  - CLAIM-053FF8708DF4944A
  - CLAIM-399A2317E71F922B
id: REQ-assumption-on-contested-firm-requirement
type: req
semantic_clauses:
  - "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change"
  - It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, when a commit holds it, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back
  - An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch
  - the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead
  - While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back
  - Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open
  - 'These are the only refusals an open assumption causes: edits, commits, merges on other branches and pushes to other branches are never refused for one'
  - Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open
  - kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it
  - An assumption closes when the person's words confirm it (a holds verdict, or a requirement that supersedes the record) or when the work it names is reversed
  - Every finding that blocks on an open assumption must list each one with its question in plain words
  - in CI it must also write them to the job summary and as error annotations
---
When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, when a commit holds it, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back. An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead. While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back. Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open. These are the only refusals an open assumption causes: edits, commits, merges on other branches and pushes to other branches are never refused for one. Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open, and kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it. An assumption closes when the person's words confirm it (a holds verdict, or a requirement that supersedes the record) or when the work it names is reversed. Every finding that blocks on an open assumption must list each one with its question in plain words, and in CI it must also write them to the job summary and as error annotations.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

Only code on origin's default branch counts as older than a record: a rule recorded on an unmerged branch made every later edit of that branch's own code look contested.

Uncommitted contradicted code has no commit to name, and refusing the assumption loops with the commit gate.

## Source

> Piotr chose "Amend the parent too" on the decision card "Apply the same 'when a commit holds it' amendment to the parent assumption rule?", 2026-12-31T22:05:44Z, for the added words "when a commit holds it".

> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z

> Piotr approved this statement as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z. His words: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."
