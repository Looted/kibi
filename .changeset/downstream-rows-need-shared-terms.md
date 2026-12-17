---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: fix -->

**Downstream requirement rows are shown only when they relate to the code in view.** When a read or an edit names the firm requirements of code that imports the file, a requirement now has to share at least one meaningful word with the symbols in view (and, for an edit, the file name). Before, the free row slots were filled with whatever else the importers implemented, so editing a repository file listed unrelated tag, search and sort rules. When the code in view has no words at all, nothing is filtered.

Technical summary: `downstreamFirmRequirements` in `agent-core/src/downstream-consumers.ts` drops candidates and importer files whose shared-term score is zero unless the view has no terms.
