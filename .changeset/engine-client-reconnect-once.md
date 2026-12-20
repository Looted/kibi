---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Requests made together while the engine daemon stops or is replaced no longer hang.** When the daemon was stopped, killed or replaced while several requests were waiting (a `kibi check` whose collectors run together, or an MCP client with concurrent calls), each request opened its own connection and some never got an answer. They now share one connection; a request that a draining daemon declines is retried on it, and a request that only waited behind a lost connection is sent on the new one without starting a daemon that has stopped. A `kibi check` that loses the engine now reports the loss after about 14 s instead of waiting for the other collectors to finish on a new daemon (24 stops and 2 kills in a test project, none hung).
