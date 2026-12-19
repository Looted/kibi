---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**The engine answers reads on several Prolog connections at once, over a framed protocol.** A Prolog query that does not wait for a write now runs beside other reads, on `min(4, cores)` connections (`KIBI_ENGINE_READ_CONNECTIONS` sets 0 to 64; 0 runs every request alone), while a write waits for the reads before it, runs alone and holds back later requests. Answers, errors, timeouts, the output bound and the read limits behave as before, and `kibi check`, `kibi check --json` and `kibi check --changed` print exactly what they printed before. On a 4-core machine that was also busy with other work, four CPU-bound reads on four connections took 235 ms against 384 ms one after another; a single small query takes 0.06 ms instead of 0.22 ms, a query that returns a 100 KB binding 5.1 ms instead of 3.9 ms, and a full `kibi check` takes the same time as before (about 35 s on that machine, 3 runs each), because the check itself still asks one question at a time. The gain arrives with callers that ask concurrently. Each extra busy connection holds its own Prolog stacks (about 16 MB for four 200,000-element lists).

Technical summary: the daemon used to drive the SWI-Prolog toplevel through standard input and scrape its output for markers, one query at a time. The Prolog child now runs `query_server.pl`: the daemon sends length-prefixed query frames, each connection is served by its own Prolog thread, and answers come back as length-prefixed segments (diagnostics, then the variable bindings). Standard input and output are the transport because they behave the same on Linux, macOS and Windows with SWI-Prolog 9.0 and later and with the bundled runtime, with no port or socket to protect. Only goals that call predicates on a read allowlist run beside other reads. Every dynamic predicate in the core has a reviewed rule (mutex, `thread_local` or safe as is), listed in `docs/engine.md`. A read that a lost session interrupted runs once more on the recycled session unless its client has left. The unknown-procedure message of an interactive query now reads like the one-shot one, and output a goal writes to standard output no longer reaches the caller.
