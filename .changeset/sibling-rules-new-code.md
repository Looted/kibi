---
"@getkibi/cli": minor
"@getkibi/runtime": minor
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: behaviour -->

**The commit gate lists the sibling rules of new code.** When a commit links a new symbol to a requirement, `kibi check --staged` lists every other current requirement on the same subject, and refuses the commit until each is marked as holding for the new code, with a test that covers it, or as not applying, with a reason of at least six words. Record the verdicts with `kb_review_firm_edit` (`sibling_holds` with `testId`, `sibling_not_applicable` with `note`); the refusal names the exact call. `kibi check-diff` repeats the check over a pull request's range.

Technical summary: a sibling shares a claim subject with a requirement the symbol implements, is not retired or superseded (a closed requirement still governs), and is not implemented by the symbol itself, whether or not code implements it yet and whatever its directory; the requirement is read from the file the knowledge base names, so any file name or folder layout works, and a verdict is bound to the statement of that same file. Links that are new in the commit are judged, and so is a symbol with a verdict whose file the commit edits; a symbol that moved or was renamed keeps its verdicts, which the gate finds at the old place and asks to record again at the new one (recording removes the files left behind). A commit that edits a requirement's statement, or adds a verdict recorded against an older one, is refused until the verdicts on it are recorded again, and the range check reports verdicts that no longer match their requirement. Verdicts are files under `.kb/sibling-reviews/<REQ>/`, bound to the sibling's statement and, in the commit gate, to the symbol's code, so a later edit asks again. The `kibi-commit-review` skill describes the step.
