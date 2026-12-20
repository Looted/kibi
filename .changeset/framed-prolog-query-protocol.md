---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**Prolog queries run over a framed protocol.** The Prolog child now runs `query_server.pl`: the CLI sends length-prefixed query frames on the child's standard input and reads answer frames from standard output, each answer carrying its status in the header and its diagnostics and variable bindings in length-prefixed segments. Every length counts bytes and both ends are binary streams, so no platform rewrites a line end or a byte. A single small query round-trip measured 0.26 ms against 0.42 ms for the toplevel scrape (median of 60 uncached runs on WSL with SWI-Prolog 10.0.2); a 100 KB multi-byte answer measured 11.1 ms against 10.0 ms.

Technical summary: the daemon used to drive the SWI-Prolog toplevel through standard input and scrape its output for markers. Queries now go to `query_server.pl` as `Q <connection> <id> <bytes>` frames and answers come back as `R <id> <status> <segments>` frames; binding values are written once into a memory file so their byte length is known without a second pass. Connection 0 serves every query in order; the per-connection thread model is in place for the read pool that follows. Answer edge cases are pinned by tests: shared variables each get their own value, unbound variables are named `_N`, and output a goal writes to standard output stays out of the answer.
