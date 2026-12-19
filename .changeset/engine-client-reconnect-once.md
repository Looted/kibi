---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Requests made together after the engine connection dropped no longer hang.** When the engine daemon stopped or was killed while several requests were waiting, each of them opened its own connection and some never got an answer, so a `kibi check` or a long-lived MCP client could wait forever; they now share one reconnection, and a request that only waited behind the lost connection is sent on the new one, while the request that was on it fails as before.
