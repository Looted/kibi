---
title: Where the sibling-rule checks read verdicts from
status: active
fact_kind: subject
subject_key: kibi.sibling_rules.verdict_source
origin:
  kind: agent
  recorded_at: '2026-12-19T06:21:58.902Z'
id: FACT-SUBJ-kibi-sibling-verdicts-from-change-tree
type: fact
---
The tree the commit gate and the range check read sibling verdicts from: the staged index for a commit, the head revision for a range. It is not the recording of verdicts (kibi.sibling_rules.verdicts) nor the gate that asks for them (kibi.commit_gate.sibling_rules).