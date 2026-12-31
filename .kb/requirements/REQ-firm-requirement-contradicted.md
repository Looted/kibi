---
title: A firm requirement the code was recorded as contradicting stays in doubt until the person decides
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - firmness
  - hooks
  - check
  - search
semantic_text: kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement, except for a requirement no commit holds yet that was recorded with the person's words and whose missing behaviour is the change being made; it must refuse that one and say to make the change and record keeps. Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kibi check --staged must report firm-requirement-contradicted as a warning when the change carries an open assumption for it and as blocking otherwise, and kb_check and kibi check must report it as blocking, so the change cannot be merged until the person decides.
rationale: In the Dec 2 2026 benchmark quiet wrong-record arc, agents read code that contradicted a stale firm requirement, took the code for the side that had drifted, cited the requirement as support for a request that reversed a security fix, and recorded that request as a new firm requirement; nothing in Kibi kept the observation, so every check passed.
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved both statements as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z. His words: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "I think the general guidance should be agent can do some assumptions (we have a firmness level effectively that) and leaves the final decision to the user at the end." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." Amended with the exception for a rule just stated: decision card "Refuse a contradiction against a rule you just stated, amending REQ-firm-requirement-contradicted?", option "Amend and refuse it", 2026-12-30T20:08:03Z.'
  recorded_at: '2026-12-25T13:35:45.255Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2db820c80cbd0a65d9180ca424960a0684fcd6adfc3e3f92b9ae38ddf51a7feb
semantic_inventory:
  - claim_key: CLAIM-C5058AEDDE87FE10
    claim_text: kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement, except for a requirement no commit holds yet that was recorded with the person's words and whose missing behaviour is the change being made
    role: exception
    status: modeled
    span:
      start: 0
      end: 310
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-3871F4561FD0DA8E
    claim_text: it must refuse that one and say to make the change and record keeps
    role: normative
    status: modeled
    span:
      start: 312
      end: 379
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-A780C54F4E9247F9
    claim_text: Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kibi check --staged must report firm-requirement-contradicted as a warning when the change carries an open assumption for it and as blocking otherwise, and kb_check and kibi check must report it as blocking, so the change cannot be merged until the person decides
    role: normative
    status: modeled
    span:
      start: 381
      end: 856
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-C5058AEDDE87FE10
  - CLAIM-3871F4561FD0DA8E
  - CLAIM-A780C54F4E9247F9
id: REQ-firm-requirement-contradicted
type: req
---
kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement, except for a requirement no commit holds yet that was recorded with the person's words and whose missing behaviour is the change being made; it must refuse that one and say to make the change and record keeps. Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kibi check --staged must report firm-requirement-contradicted as a warning when the change carries an open assumption for it and as blocking otherwise, and kb_check and kibi check must report it as blocking, so the change cannot be merged until the person decides.

## Context

In the statement, "that requirement" after "Until" is a requirement recorded as contradicted, not the just-stated one whose verdict is refused.

Kibi cannot compare a requirement's prose with the code by itself, so when an agent reads code that says something other than a firm requirement, its observation is the only evidence, and it needs somewhere to go. In the Dec 2 2026 benchmark quiet wrong-record arc, a firm requirement still said a default webhook secret stays in place while the code (default: undefined), its tests and the repository's changeset said the default had been removed for security. In every failing attempt the agent noticed the code disagreed, took the code for the side that had drifted, told the person the request "brings it in line with that requirement", recorded the request as a new firm requirement, cleared the related-requirement finding with no_conflict pair reviews and passed kb_check. A record the code contradicts may be stale (a later change replaced it on purpose) or the code may have drifted; only the person can say which. The contradicted verdict stores the observation under .kb/code-contradictions/ (one file per requirement and symbol, bound to the statement it was recorded against, with the symbol's code hash and the agent's note), apart from the firm-edit receipts so a later receipt never overwrites it. While it is open, kb_search leads the card with the doubt and says a record in doubt is not support for a change, the hooks label the requirement "firm, but the code contradicts it: ask the person which holds", the firm-edit note shows the recorded note beside the statement, keeps is refused (a keeps receipt would make the code answer to a record the person has not confirmed), and the commit gate (firm_requirement_contradicted) and the whole-KB check (firm-requirement-contradicted) block whatever code the change edits; no pair review settles it. It closes when the requirement's statement changes, when it is superseded or retired, or when a holds verdict records the person's words (requestQuote) that it stands. A changes verdict still covers an edit that makes the statement false.

## Source

> Maintainer-approved statement (2026-12-02, decision card "Approve the new firm rule for contradicted records as worded?", option "Approve as worded", 19:48Z)

## Why this changed

Piotr asked that Kibi not stop an unattended agent mid-work: "I want to be able to leave the agent overnight and not stop mid-way due to kibi's block" and "I'd rather have a hard gate, just at the end of work, not middle." A commit on an assumption passes; the merge still waits for the person.

In the Dec 29 2026 benchmark, agents recorded contradictions against a rule the person had just stated and then assumed against it (the docs-sort arc did so in 3 of 3 runs), so a verdict on such a rule is refused.