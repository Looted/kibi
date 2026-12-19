---
"@getkibi/agent-core": minor
"kibi-claude": minor
"kibi-antigravity": minor
---

<!-- release: behaviour, highlight -->

**Claude Code and Antigravity warn the agent about an edit of firm code instead of asking you.** Before, an edit of code that implements a firm requirement opened a permission prompt (Claude Code `permissionDecision: "ask"`, Antigravity `force_ask`), so a session nobody was watching stopped until someone answered. The hooks now let the edit run and give the agent the same firm-edit notice the Cursor and ZCode hooks give (Codex gives it too, with the first edit held once, and OpenCode holds the first edit once): the requirement, its statement and the `kb_review_firm_edit` input. `kibi check --staged` still blocks the commit until each edited symbol has a current keeps receipt. The notice is given once per requirement per session, until the edit lands. `KIBI_CONFIRM_FIRM_EDITS=0` still turns it off. A change of the Kibi level or a lowered `required_evidence` is not put to you during the session either: the hooks warn the agent, you approve it at signoff, and `kibi check --staged` blocks the commit until you do.

Technical summary: `firmEditConfirmation` and `firmEditContext` are removed from `@getkibi/agent-core`; both hosts use `firmEditNotice`. Requirement REQ-claude-firm-edit-confirmation is superseded by REQ-firm-edit-warns-agent-commit-gate-blocks, and REQ-antigravity-hook-lifecycle-and-scoping by REQ-antigravity-hook-lifecycle-warns-firm-edits.
