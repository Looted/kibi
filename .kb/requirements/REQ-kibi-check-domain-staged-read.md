---
title: The commit gate reads a code-read domain and every file it loads from the staged index
status: open
priority: must
firmness: default
required_evidence: tested
tags:
  - proof
semantic_text: The commit gate reads each code-read domain, and every tracked file it loads, from the staged index, and judges the requirement whenever a commit stages any of those files.
rationale: A domain that imports its members from another module was read without that module, so a comment-only edit was refused and a member added in the module passed the commit gate.
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-19, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-19T18:06:37.972Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d2b82bdfeb62e7052963c09fad42cebd3519b9b6c43738a7cf84ae952a2334d0
semantic_inventory:
  - claim_key: CLAIM-846FFE2CB6C17513
    claim_text: The commit gate reads each code-read domain, and every tracked file it loads, from the staged index, and judges the requirement whenever a commit stages any of those files
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 171
logic_claims:
  - CLAIM-846FFE2CB6C17513
id: REQ-kibi-check-domain-staged-read
type: req
---
The commit gate reads each code-read domain, and every tracked file it loads, from the staged index, and judges the requirement whenever a commit stages any of those files.

## Context

The commit gate judges a requirement that names a code-read domain against the code being committed, so it reads the domain from the staged index and never from the working tree. A domain file seldom holds every member itself: it imports a list from another module, through a relative path, a compiler alias, a workspace package linked under node_modules, a symlinked directory, a Python package elsewhere in the repository or a Prolog load. Reading only some of those files made a comment-only edit look like an unreadable domain and let a member added in an imported file pass. A load that cannot be resolved to tracked files reads the whole staged tree, so the gate never reads less than kibi check, and the listing it makes never grows with the repository. It refines REQ-kibi-check-domain-member-coverage. The maintainer approved this statement as worded on 2026-12-19.
