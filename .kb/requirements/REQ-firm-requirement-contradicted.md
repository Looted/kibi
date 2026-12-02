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
semantic_text: kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement. Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kb_check and kibi check --staged must report firm-requirement-contradicted as blocking.
rationale: In the Dec 2 2026 benchmark quiet wrong-record arc, agents read code that contradicted a stale firm requirement, took the code for the side that had drifted, cited the requirement as support for a request that reversed a security fix, and recorded that request as a new firm requirement; nothing in Kibi kept the observation, so every check passed.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer-approved statement (2026-12-02, decision card "Approve the new firm rule for contradicted records as worded?", option "Approve as worded", 19:48Z): "kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement. Until that requirement is superseded or restated, or a holds verdict records the person''s words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kb_check and kibi check --staged must report firm-requirement-contradicted as blocking."'
  recorded_at: '2026-12-02T19:59:37.490Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 21d555dc65d6e62228d9027003a7ce7b4685d6a360413eeefc6d2cdedf4907d6
semantic_inventory:
  - claim_key: CLAIM-0A31FCA1BEC58F45
    claim_text: kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement
    role: normative
    status: modeled
    span:
      start: 0
      end: 169
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-994A83E9E1BCD28A
    claim_text: Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kb_check and kibi check --staged must report firm-requirement-contradicted as blocking
    role: normative
    status: modeled
    span:
      start: 171
      end: 469
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-0A31FCA1BEC58F45
  - CLAIM-994A83E9E1BCD28A
id: REQ-firm-requirement-contradicted
type: req
---
kb_review_firm_edit must accept a contradicted verdict, carrying the current statement version, that records that the code already contradicts a current firm requirement. Until that requirement is superseded or restated, or a holds verdict records the person's words that it stands, kb_review_firm_edit must refuse keeps for it, kb_search and the hooks must mark it as in doubt, and kb_check and kibi check --staged must report firm-requirement-contradicted as blocking.

## Context

Kibi cannot compare a requirement's prose with the code by itself, so when an agent reads code that says something other than a firm requirement, its observation is the only evidence, and it needs somewhere to go. In the Dec 2 2026 benchmark quiet wrong-record arc, a firm requirement still said a default webhook secret stays in place while the code (default: undefined), its tests and the repository's changeset said the default had been removed for security. In every failing attempt the agent noticed the code disagreed, took the code for the side that had drifted, told the person the request "brings it in line with that requirement", recorded the request as a new firm requirement, cleared the related-requirement finding with no_conflict pair reviews and passed kb_check. A record the code contradicts may be stale (a later change replaced it on purpose) or the code may have drifted; only the person can say which. The contradicted verdict stores the observation under .kb/code-contradictions/ (one file per requirement and symbol, bound to the statement it was recorded against, with the symbol's code hash and the agent's note), apart from the firm-edit receipts so a later receipt never overwrites it. While it is open, kb_search leads the card with the doubt and says a record in doubt is not support for a change, the hooks label the requirement "firm, but the code contradicts it: ask the person which holds", the firm-edit note shows the recorded note beside the statement, keeps is refused (a keeps receipt would make the code answer to a record the person has not confirmed), and the commit gate (firm_requirement_contradicted) and the whole-KB check (firm-requirement-contradicted) block whatever code the change edits; no pair review settles it. It closes when the requirement's statement changes, when it is superseded or retired, or when a holds verdict records the person's words (requestQuote) that it stands. A changes verdict still covers an edit that makes the statement false.

## Source

> Maintainer-approved statement (2026-12-02, decision card "Approve the new firm rule for contradicted records as worded?", option "Approve as worded", 19:48Z)
