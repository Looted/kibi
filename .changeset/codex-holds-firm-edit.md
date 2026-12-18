---
"@getkibi/codex": minor
---

<!-- release: behaviour -->

**Codex now holds the first edit of firm code.** When an edit changes code that implements a firm requirement, Codex's pre-edit hook stops it once per requirement per session and tells the agent which rule it touches. The agent asks you before an edit that breaks the rule, or makes the same edit again when it keeps the rule, and records its verdict with `kb_review_firm_edit`.

Technical summary: the PreToolUse hook returns `permissionDecision: "deny"` with the firm-edit notice and the requirement context as `permissionDecisionReason`, for the edit tools and for shell calls that write files in place. The requirement is marked settled before the deny, so the same edit made again goes through; when that mark cannot be written the edit is not held, so it is never held twice. The notice no longer says the edit is already applied. The notice for a change of the Kibi level or of a requirement's `required_evidence` now says the change is made and to ask now and undo it unless you agree, since Codex shows that context after the call ran. The hooks still never write to `.kb`.
