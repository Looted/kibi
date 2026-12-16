---
title: Kibi Supersede Source Tags
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.80
  - confidence-band:medium
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:subject
  - vocabulary:new-subject
fact_kind: subject
subject_key: kibi.supersede.source_tags
canonical_key: kibi.supersede.source_tags
claim_key: CLAIM-181C0F01FA1B44FD
claim_text: A supersede plan must list every source line that tags the superseded requirement, and must not edit source files.
origin:
  kind: agent
  recorded_at: '2026-12-16T15:08:45.226Z'
id: FACT-SUBJECT-D1F522308239862B
type: fact
---
The source lines of tracked files outside .kb that name the superseded requirement id as a whole token, listed in the plan with file and line. It includes comments and strings; it excludes a longer id that only starts with the requirement id, and the knowledge base's own files, which the plan moves or rewrites.