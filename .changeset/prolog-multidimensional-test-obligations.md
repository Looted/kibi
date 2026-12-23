---
"@getkibi/core": minor
"@getkibi/cli": minor
---

<!-- release: internal -->

**The engine can derive test obligations from typed claims.** The typed JSON-RPC transport gains a `derive_obligations` method that lists a requirement's `OBL-` test obligations: numeric and set boundaries, `kibi.logic.v1` MC/DC clause flips and `unless` exception overrides, pairs of boundary cases, and string and state-order negatives. No `kibi` command or MCP tool calls it yet, and it changes no proof status.

An obligation counts as covered when a scenario assumes facts that state its values; one that scenario facts cannot state is reported as `unspecified`. A call returns 12 obligations unless it asks for up to 200.
