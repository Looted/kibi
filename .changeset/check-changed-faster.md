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

<!-- release: performance -->

**`kibi check --changed` is faster on large knowledge bases.** The staged symbol rules no longer load every symbol record of the project into their scratch store, only the symbols the change touches (and what they link to), the evidence floor skips copying the store when none of the changed requirements can be in it, and a YAML document that several rules read is parsed once. On Kibi's own knowledge base (about 4,500 symbols, 4-core Linux machine), a check after adding a firm-edit receipt went from 19.2 s to 13.4 s and a check after a code edit from 20–26 s to 17–20 s. Findings are unchanged: the output is byte-identical to before.

The scratch store for the staged symbol rules starts with every entity that is not a symbol and takes the changed symbols once the check knows them (`symbolProjection`); no rule walks from one symbol to another, and symbols named by another entity's relationship, or by a projected symbol's own, are always included. The first projection into a fresh store no longer retracts relationships that cannot exist. The evidence floor copies the synced store only when `sync-cache.json` names a document for a changed requirement, a pending source exists, the change deletes or renames an entity document, or the cache cannot be read. `loadYamlMemo` memoizes parses of texts over 2 KB by content, bounded to 32 MB of source text, and hands each caller its own copy.
