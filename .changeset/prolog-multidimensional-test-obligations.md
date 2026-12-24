---
"@getkibi/core": minor
"@getkibi/cli": minor
---

<!-- release: internal -->

**The engine can derive test obligations from typed claims.** The typed JSON-RPC transport gains a `derive_obligations` method that lists a requirement's `OBL-` test obligations: numeric and set boundaries, masking MC/DC over the conditions of a `kibi.logic.v1` rule and its `unless` clauses, pairs of boundary cases, and string and state-order negatives. No `kibi` command or MCP tool calls it yet, and it changes no proof status.

An obligation counts as covered when a scenario assumes facts that state its values; one that scenario facts cannot state, or whose outcome nothing predicts (an `oblige` or `assert` rule that does not apply), is reported as `unspecified`. A call returns 12 obligations unless it asks for up to 200.
