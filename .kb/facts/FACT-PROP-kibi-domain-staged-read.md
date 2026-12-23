---
title: The commit gate leaves no loaded file unread from the staged index
status: active
fact_kind: property_value
subject_key: kibi.domain_staged_read
property_key: loaded_files_not_read_from_index
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-846FFE2CB6C17513
claim_text: The commit gate reads each code-read domain, and every tracked file it loads, from the staged index, and judges the requirement whenever a commit stages any of those files
text_ref: packages/cli/src/traceability/staged-code-tree.ts
origin:
  kind: agent
  recorded_at: '2026-12-19T17:14:11.750Z'
id: FACT-PROP-kibi-domain-staged-read
type: fact
---
The number of files a code-read domain loads (relative imports, aliases, workspace packages, linked directories, Python and Prolog loads) that the commit gate does not read from the staged index is zero, and a commit that stages one of them judges the requirement.