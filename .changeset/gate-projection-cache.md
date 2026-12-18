---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**`kb_check` and the commit gate reuse the projected knowledge base between runs.** A changed-files check on Kibi's own repository takes about 6 s instead of 11.5 s when nothing but source code changed (3 runs each), because the gate no longer rebuilds its temporary copy of the knowledge base on every call.

Technical summary: after projecting the non-symbol knowledge into its scratch store, the gate saves a snapshot of the store (`projection-cache.snapshot`) and a manifest of one hash per projected entity (`projection-cache.json`) in the per-user cache directory `$XDG_CACHE_HOME/kibi/projection/<id>` (else `~/.cache/kibi/projection/<id>`), where `<id>` is a digest of the branch store's real path. The directory is created private to the user (mode 0700) and a symbolic link, another owner's directory or a directory others can access is not used. The branch store itself is not written, and the gate keeps one snapshot per workspace branch; the directories of branches that no longer exist can be deleted by hand. The next run loads the snapshot, checks its digest and triple count, and projects again only the entities whose hash changed, those that are new or removed, and those with a relationship to one of them. A cache of another SWI-Prolog, Kibi version or Prolog core, a damaged or partial cache, or a change to more than a quarter of the entities falls back to the full projection and rewrites the cache.
