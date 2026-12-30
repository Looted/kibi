---
"@getkibi/core": patch
---

<!-- release: performance -->

**Attaching a large branch store and checking rule coverage are faster.**

- The check for a doubled snapshot compares every triple, so it now runs once for each snapshot instead of at every attach. A clean snapshot is recorded in the branch store and compared again only after it is rewritten. On a 406,000-triple store an attach went from about 1.7 s to 1.0 s.
- A repair of a doubled snapshot that is cut off before the clean snapshot is written is finished, and reported, by the next attach.
- Rule condition coverage settles conditions that share no variable separately. A rule with several alternative groups, each with its own variable, no longer passes the search bound, so a scenario that does not exercise it is answered at once and one that does is counted.
- The proof memo gives up one entry when it is full instead of emptying itself.
