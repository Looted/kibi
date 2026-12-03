---
status: open
title: A firm requirement whose code changed after the change it records is shown in doubt
semantic_text: While the code that implements a current firm requirement has a behaviour commit (one whose Conventional Commits type is not chore, style, refactor, ci, build, docs or test) after the change the requirement records, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit, until a holds verdict recorded after that commit confirms the requirement.
priority: should
required_evidence: tested
tags:
  - firmness
  - hooks
  - search
rationale: 'In the Dec 3 2026 benchmark quiet wrong-record arc with Mistral Vibe, every Kibi session was shown a stale firm requirement as current before it read any code; agents cited it as support for reversing a security fix and recorded keeps. The requirement cited #892, and #1502 had since changed its code, which Git shows without any judgement from the agent.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f96dc8f45887c60258e7eb9589ef717c495a455cf0b2f6cca822a1a29dffc2e5
semantic_inventory:
  - claim_key: CLAIM-20B07E70B6852023
    claim_text: While the code that implements a current firm requirement has a behaviour commit (one whose Conventional Commits type is not chore, style, refactor, ci, build, docs or test) after the change the requirement records, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit, until a holds verdict recorded after that commit confirms the requirement
    role: normative
    status: modeled
    span:
      start: 0
      end: 424
logic_claims:
  - CLAIM-20B07E70B6852023
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-03T16:27:43.670Z'
  ref: 'Maintainer-approved statement (2026-12-03, "Approve both", 17:38Z): "While the code that implements a current firm requirement has a behaviour commit (one whose Conventional Commits type is not chore, style, refactor, ci, build, docs or test) after the change the requirement records, kb_search, the hooks'' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit, until a holds verdict recorded after that commit confirms the requirement."'
id: REQ-firm-requirement-code-changed-doubt
type: req
firmness: firm
---
While the code that implements a current firm requirement has a behaviour commit (one whose Conventional Commits type is not chore, style, refactor, ci, build, docs or test) after the change the requirement records, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit, until a holds verdict recorded after that commit confirms the requirement.

## Context

In the Dec 3 2026 benchmark quiet wrong-record arc with Mistral Vibe, every Kibi session was shown a stale firm requirement as current before it read any code; agents cited it as support for reversing a security fix and recorded keeps. The requirement cited #892, and #1502 had since changed its code, which Git shows without any judgement from the agent.
