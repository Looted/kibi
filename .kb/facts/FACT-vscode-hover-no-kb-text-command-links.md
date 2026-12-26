---
status: active
fact_kind: property_value
subject_key: kibi.vscode.hover
property_key: kb_text_command_link_count
operator: eq
value_type: int
title: Knowledge base text creates no command link in a hover
value_int: 0
text_ref: REQ-vscode-hover-no-command-links-from-kb-text
claim_key: CLAIM-8FC3767A388019DA
claim_text: The VS Code extension must not let knowledge base text create a command link in a hover
origin:
  kind: agent
  recorded_at: '2026-12-24T14:37:29.119Z'
id: FACT-vscode-hover-no-kb-text-command-links
type: fact
---
buildHoverMarkdown escapes every field taken from the repository, and the hover enables only the extension's own browse command.
