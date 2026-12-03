---
"kibi-agent-core": minor
"kibi-cli": minor
"kibi-vibe": minor
"kibi-claude": patch
"kibi-codex": patch
"kibi-cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

A firm requirement whose code changed in Git after the change it records is now shown in doubt wherever Kibi shows it: in `kb_search`, in the requirement rows the hooks add when code is read or edited, and in the firm-edit review. Kibi names the newest such commit and any changeset it touched, so an agent checks the code before citing an outdated decision as support. A person's `holds` verdict, recorded after that commit, clears it. In Mistral Vibe, Kibi now holds the first edit of a firm requirement's code before it lands, as the other hosts ask before such an edit. The Vibe prompt hook also shows the in-doubt reason on its search hits.

Technical summary: `kibi-agent-core` adds `code-drift` (`codeChangedAfterRecord`, `describeCodeChange`), `linkedCodeOf` in the knowledge index and `EntitySummary.codeChanged`. A requirement is anchored on the pull request or commit its origin cites, else on the commit that added it. Commits whose Conventional Commits type is chore, style, refactor, ci, build, docs or test are ignored, and the symbol's line range is followed with `git log -L` when its coordinates are known. `describeEntity`, the firm-edit statement lines and `kb_search` cards and notes show the doubt. `kibi-vibe` adds the `kibi-firm-edit` `pre_tool` hook (`firmEditBeforeReason`): it denies the edit with the requirement, its statement and the review input until a `keeps` receipt recorded after the denial covers the same edit, and it is off with `KIBI_CONFIRM_FIRM_EDITS=0`. The host plugins' hook bundles are rebuilt.
