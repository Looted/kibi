---
"@getkibi/core": patch
---

<!-- release: performance -->

**Attaching a large branch store is faster.** On a generated store of 406,000 triples, an attach went from 1.70 s to about 1.0 s.

Technical summary: the check for a doubled snapshot compares every triple, so a clean snapshot is now recorded in the branch store by the name, size and time of its files and compared again only after it is rewritten. <!-- test: packages/core/tests/kb.plt::attach_checks_each_snapshot_once -->
