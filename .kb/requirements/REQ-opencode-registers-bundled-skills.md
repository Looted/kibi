---
title: The OpenCode plugin registers Kibi's bundled skills as native OpenCode skills and keeps the user's skill paths
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - opencode
  - skills
  - agent-hosts
origin:
  kind: human
  ref: Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration without removing the paths the user listed."
  approved_by: maintainer
  recorded_at: '2026-12-14T08:04:00.000Z'
semantic_text: The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration without removing the paths the user listed.
semantic_clauses:
  - The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration
  - without removing the paths the user listed
rationale: An OpenCode agent only found the bundled skills by calling kb_skills; registering them as native OpenCode skills lists them without a call. Reason as the change states it (.changeset/opencode-native-skills.md).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b62777cb06579330fc7d0cc1565caa9e7e8a4f01e234df0bd4a036ecb701799e
semantic_inventory:
  - claim_key: CLAIM-E97A9E74DEB87D83
    claim_text: The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration
    role: normative
    status: modeled
    span:
      start: 0
      end: 152
  - claim_key: CLAIM-45856D4AAC2146BB
    claim_text: without removing the paths the user listed
    role: descriptive
    status: modeled
    span:
      start: 153
      end: 195
logic_claims:
  - CLAIM-E97A9E74DEB87D83
  - CLAIM-45856D4AAC2146BB
id: REQ-opencode-registers-bundled-skills
type: req
---
The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration without removing the paths the user listed.

## Context

An OpenCode agent only found the bundled skills by calling kb_skills; registering them as native OpenCode skills lists them without a call. Reason as the change states it (.changeset/opencode-native-skills.md).

## Source

> Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "The OpenCode plugin must register Kibi's bundled skills as native OpenCode skills by adding its shipped skills folder to the user's skills configuration without removing the paths the user listed."
