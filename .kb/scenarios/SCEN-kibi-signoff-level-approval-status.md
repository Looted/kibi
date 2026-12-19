---
title: Signoff shows whether each level change or lowered floor is approved
status: active
expects: success
tags:
  - levels
  - signoff
origin:
  kind: agent
  recorded_at: '2026-12-18T20:42:05.226Z'
id: SCEN-kibi-signoff-level-approval-status
type: scenario
---
Given a level change and a lowered required_evidence in the reviewed range, when nobody has recorded an approval, then kibi signoff lists each as waiting for the person's answer. Once the approval is recorded with the person's name and words, kibi signoff lists the same change as approved by that person, in their words.