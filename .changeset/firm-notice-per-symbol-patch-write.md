---
"@getkibi/agent-core": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**An `apply_patch` or whole-file write is checked symbol by symbol for firm requirements.** Codex's `apply_patch` and the `write` and `apply_patch` tools of OpenCode (and a `content` write on the other hosts) held or noticed the whole file, so an edit in a function with no rule was told to review the firm rules of the other functions in that file. The hook now reads the changed lines from the patch hunks, or from the difference between the file and the new content, and names only the symbols those lines touch, as it already did for `Edit`. A patch that adds, deletes or moves a file, or whose lines it cannot find, still counts as touching the whole file.

Technical summary: `editFocus` in `agent-core/src/snippets.ts` takes an optional `base` and derives ranges from `apply_patch` sections (`parsePatchSections`, moved to `path-policy.ts`) and from `content` writes (shared leading and trailing lines trimmed); the Codex, ZCode and OpenCode hooks pass their base directory, and OpenCode computes the focus for every edit tool, not only `edit`.
