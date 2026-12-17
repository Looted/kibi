---
"@getkibi/agent-core": minor
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"@getkibi/opencode": patch
"kibi-vibe": patch
---

<!-- release: new -->

**Reads and edits show the firm requirements of the code that uses them.** When an agent reads a source file, the requirement rows now also name, as `used by <symbol> (<file>)`, the current firm requirements of linked code that imports that file, and before an edit the same requirements come as a `Downstream consumers with firm requirements:` block. Before, only the requirements of the code in view (and of what it calls) were shown, so a rule held by a module that depends on the file, such as a share link that must survive a document being trashed, surfaced only after the edit broke it.

A read adds at most two downstream rows, after the rows of the code itself and within the same row and character caps. A requirement is shown once per session, whether a read row or an edit named it first. A file imported by more than six linked files is skipped, so a common module does not flood every edit; imports are resolved for JavaScript and TypeScript sources only. The edit note shares the edit snippet's character budget, and OpenCode and Vibe, which have no edit snippet, add it to the held-edit notice of a firm requirement.

Technical summary: new `downstream-consumers` module with a reverse-import lookup over the KB-linked files; `readContext` takes `downstream` rows and `hookReadRows` finds them for directly read files; `downstreamEditNote`, `claimDownstreamNote`, `withDownstreamNote`, `downstreamEditText` and `snippetBudgetWith` in `snippets`; `editKnowledgeContext` takes `workspaceRoot` and `files`.

The downstream rows are chosen by relevance: requirements whose title or statement share more words with the symbols being read or edited (and, for an edit, the file's name) come first, then direct importers before module consumers, then consumers that reference a symbol in view, then by id. Large indexes are scanned most relevant first, up to 1,500 consumer files, so a late importer is no longer skipped.
