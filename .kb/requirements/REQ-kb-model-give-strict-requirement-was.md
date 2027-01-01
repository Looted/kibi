---
title: kb_model gives a new strict requirement a readable id
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T21:09:49.771Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A hashed id such as REQ-AUTO-1E5F says nothing about the rule, so a reader cannot tell entries apart in a list or a link.
semantic_text: kb_model must give a strict requirement it was passed no id for a readable id derived from the words of the statement, numbered when another rule holds it, and must keep the id of a requirement already authored for the same statement.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b6cff11ee46b698860fe838197650b961f79b259fb57b08d1895691f3ddab9ba
semantic_inventory:
  - claim_key: CLAIM-617365BE7D2112C4
    claim_text: kb_model must give a strict requirement it was passed no id for a readable id derived from the words of the statement, numbered when another rule holds it, and must keep the id of a requirement already authored for the same statement
    role: normative
    status: modeled
    span:
      start: 0
      end: 233
    subjects:
      - kibi.modeling.requirement
logic_claims:
  - CLAIM-617365BE7D2112C4
id: REQ-kb-model-give-strict-requirement-was
type: req
required_evidence: tested
---
kb_model must give a strict requirement it was passed no id for a readable id derived from the words of the statement, numbered when another rule holds it, and must keep the id of a requirement already authored for the same statement.

## Context

A hashed id such as REQ-AUTO-1E5F says nothing about the rule, so a reader cannot tell entries apart in a list or a link.
