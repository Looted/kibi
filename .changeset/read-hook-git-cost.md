---
"@getkibi/agent-core": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: performance -->

**A Read hook no longer spawns thousands of `git` processes on a large knowledge base.** The hooks used to read the Git history of every firm requirement they ranked, shown or not, and to read each file of a commit once for every requirement linked to the code it changed. They now read a firm requirement's history only for the rows they show, and read each commit's files once, in a single `git cat-file --batch` call. On Kibi's own repository (about 175 current firm requirements) a Read of a source file whose rows show none in doubt went from about 4,300 `git` processes to none. What the hooks report is unchanged.
