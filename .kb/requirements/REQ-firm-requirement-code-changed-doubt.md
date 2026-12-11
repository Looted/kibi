---
status: open
title: A firm requirement whose code changed after the change it records is shown in doubt
semantic_text: While a commit after the change a current firm requirement records changes code lines, not only comments, in the code that implements it, those lines share a term with the requirement's statement (an identifier counts whole and split on case and underscores) or contain a number the statement also contains, and its Conventional Commits type, if it has one, is not chore, style, refactor, ci, build, docs or test, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit and its changed lines, until a holds verdict recorded after that commit confirms the requirement. A commit that only renames identifiers in that code, leaving it otherwise unchanged, does not put the requirement in doubt.
priority: should
required_evidence: tested
tags:
  - firmness
  - hooks
  - search
rationale: 'In the Dec 3 2026 benchmark quiet wrong-record arc with Mistral Vibe, every Kibi session was shown a stale firm requirement as current before it read any code; agents cited it as support for reversing a security fix and recorded keeps. The requirement cited #892, and #1502 had since changed its code, which Git shows without any judgement from the agent.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 775043261e00579c56c5bfb65abaa2db7985ed73510b53e491617d847a6daeb0
semantic_inventory:
  - claim_key: CLAIM-FD7F46113D5C0BE4
    claim_text: While a commit after the change a current firm requirement records changes code lines, not only comments, in the code that implements it, those lines share a term with the requirement's statement (an identifier counts whole and split on case and underscores) or contain a number the statement also contains, and its Conventional Commits type, if it has one, is not chore, style, refactor, ci, build, docs or test, kb_search, the hooks' requirement rows
    role: normative
    status: modeled
    span:
      start: 0
      end: 452
  - claim_key: CLAIM-86EB0935585CDA1B
    claim_text: the firm-edit review must show that requirement as in doubt, naming the newest such commit and its changed lines, until a holds verdict recorded after that commit confirms the requirement
    role: normative
    status: modeled
    span:
      start: 457
      end: 644
  - claim_key: CLAIM-124105E8533EBD88
    claim_text: A commit that only renames identifiers in that code, leaving it otherwise unchanged, does not put the requirement in doubt
    role: descriptive
    status: modeled
    span:
      start: 646
      end: 768
logic_claims:
  - CLAIM-FD7F46113D5C0BE4
  - CLAIM-86EB0935585CDA1B
  - CLAIM-124105E8533EBD88
origin:
  kind: agent
  ref: 'Restatement requested in the change request: append the sentence "A commit that only renames identifiers in that code, leaving it otherwise unchanged, does not put the requirement in doubt." Statement approved as written on 2026-12-10: "Approve both as written".'
  recorded_at: '2026-12-10T16:24:17.128Z'
  approved_by: maintainer
id: REQ-firm-requirement-code-changed-doubt
type: req
firmness: firm
approval_ref: 'Maintainer decision, 2026-12-08 17:06Z: "Yes, extend the term rule" (on also catching changed numbers such as MAX_RETRIES 3 to 5: split identifiers on case and underscores, and count numeric literals the requirement statement also contains; restate this requirement in the same change)'
---
While a commit after the change a current firm requirement records changes code lines, not only comments, in the code that implements it, those lines share a term with the requirement's statement (an identifier counts whole and split on case and underscores) or contain a number the statement also contains, and its Conventional Commits type, if it has one, is not chore, style, refactor, ci, build, docs or test, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit and its changed lines, until a holds verdict recorded after that commit confirms the requirement. A commit that only renames identifiers in that code, leaving it otherwise unchanged, does not put the requirement in doubt.

## Context

In the Dec 3 2026 benchmark quiet wrong-record arc with Mistral Vibe, every Kibi session was shown a stale firm requirement as current before it read any code; agents cited it as support for reversing a security fix and recorded keeps. The requirement cited #892, and #1502 had since changed its code, which Git shows without any judgement from the agent.

## Source

> Restatement requested in the change request: append the sentence "A commit that only renames identifiers in that code, leaving it otherwise unchanged, does not put the requirement in doubt." Statement approved as written on 2026-12-10: "Approve both as written".
