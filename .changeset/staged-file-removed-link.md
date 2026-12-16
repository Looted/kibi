---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**A staged file that loses its last requirement link is now flagged.** Editing a file such as a `.css` or `.json` while the same change removes its only `implements` link used to pass silently, because the link it had before the change still counted as ownership. Now a file that survives the change is judged by the links the change leaves, so `staged_file_ownership_missing` or `staged_file_impact_review_needed` appears. A deleted file still shows the ownership it had before.

`analyzeStagedFileCoverage` takes ownership and relationship shards from the effective (post-change) state for every file whose status is not `D`, and from head only for deleted files. The owner-findings candidates in `check` come from the same coverage result, so removed links no longer leak into them.
