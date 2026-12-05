---
"kibi-agent-core": patch
"kibi-cli": patch
"kibi-vibe": minor
"kibi-claude": patch
"kibi-codex": patch
"kibi-cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

A firm requirement is now put in doubt only by a commit whose changed code lines (not comments) share a term with its statement, so a change to one field of a shared symbol no longer casts doubt on the requirements about its other fields, and repositories without Conventional Commits no longer see every commit count. The doubt names the changed lines. When a firm requirement under review is in doubt, the firm-edit review on every host and the Vibe pre-edit hold now lead with the doubt and say that the verdict is `contradicted`, not `keeps`, when the code before the edit already says otherwise, even if the edit agrees with the record. A `kb_upsert` that writes a pair review against a requirement in doubt now says so and asks the writer to show the person the doubt before they approve the verdict. The Vibe prompt hook no longer searches the KB for each prompt, as no other host does; it keeps the rule note, and requirements reach the agent next to the code.

Technical summary: `code-drift` reads each candidate commit's patch (`git log -L` with the patch, or `-p --unified=0`), keeps added and removed code lines that are not comment-only, and counts the commit only when a line shares a term (`termsOf`) with the requirement's statement; `CodeChange.lines` carries the first changed lines. `firmStatementLines` and `firmEditBeforeReason` lead with a requirement in doubt. `pairReviewDoubtWarnings` adds the `pair-review-partner-in-doubt` note to `kb_upsert`. `kibi-prompt-context.mjs` emits only the rule note.
