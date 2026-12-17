---
title: A firm-edit review of a firm requirement with a recorded reason asks nothing
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T06:45:40.147Z'
id: SCEN-NEG-firm-edit-review-asks-missing-reason
type: scenario
---
Given a firm requirement with a recorded reason, when its code is reviewed with kb_review_firm_edit, then the result carries no ask for a reason and no kb_upsert step; a default requirement is never reviewed.