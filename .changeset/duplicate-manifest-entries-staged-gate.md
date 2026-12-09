---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi check --staged` names two manifest entries that share a source file and title.** When a changed declaration matches several `.kb/symbols.yaml` entries, the check now reports a blocking `duplicate_symbol_manifest_entries` error naming every entry id, the file and the title, and says to merge the entries or give each a distinct title, instead of leaving only a misleading "0 of 1 link(s)". The `duplicate_symbol_coordinate_review` advice no longer points at refreshing coordinates for a title collision, and the check no longer offers to write a third record for the colliding declaration.
