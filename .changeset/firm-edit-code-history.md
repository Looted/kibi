---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**The firm-edit note states the history of the edited lines when its requirement is not in doubt, asks the agent to check with the person first, and `holds` there needs the person's reply to that question.** When the edited code last changed before a firm requirement was recorded and nothing has touched the file since, the note says so.

After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the commit that introduced the current behaviour of the edited symbol's lines (short id, subject and date; the file's commits when the lines are unknown) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line says the current behaviour predates the record and was made by that commit, and that before any edit that changes it the agent must ask the person, naming the commit and what it does; the request that prompted the edit does not settle it. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.

`kb_review_firm_edit` now refuses a `holds` review in that case unless it carries `conflictQuestion`, the exact question put to the person, which must name the commit the note gave (the commit for the edited lines, or the file's last commit when the lines have no history), and `requestQuote` is the person's reply to it: a missing question, a question that does not name the commit, an empty reply, or a reply that is the question or part of it is refused, with a message telling the agent to ask the person, naming the commit and what it does. The request that prompted the edit no longer counts as the person's words there. The question is stored beside the reply in the confirmed contradiction. Where the code changed after the requirement was recorded, or Git has no history for the file, `holds` is unchanged. The tool schema, the `kibi review-firm-edit` input, the history line and the decisions skill name the new field.

That commit is chosen among the newest twenty that touched the lines: commits that only reformat (the same lines once whitespace, quote style, trailing commas and semicolons are ignored, a reordering, or comments only) are skipped, and the newest remaining one whose changed lines share a term with the requirement's statement is cited, else the newest remaining one, else the last commit. When the last commit that touched the lines is a different one, the line adds `(last touched by <id> "<subject>", formatting or another change)`, and a `holds` question must name one of those two commits.

`kb_review_firm_edit` looks the edited symbol up in HEAD before it reads that history: the lines of the working tree are not the lines Git follows, so an edit that added or removed lines above or inside the symbol made the check read other code, and it named a different commit from the note. A `holds` question that names the commit the note cited is accepted again; the refusal names only the commits of the symbol's lines, and the file's commits only when the lines have no history.

That lookup also finds a module-private top-level function, class or `const`/`let` binding in HEAD's text, and failing that uses the span the knowledge index stores for the symbol, so a symbol that is not exported no longer falls back to the file's commits.

The same lookup runs when the review is sent before any edit, so a module-private function whose file equals HEAD is judged by its own lines too.
