---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi engine stop` no longer waits forever on an engine that is alive but not answering.** A daemon that was stopped (`kill -STOP`) or wedged never replied to the stop request, so the command, and the engine replacement `kibi sync` performs, hung without limit. The request is now given the usual five seconds, after which the command ends with `ENGINE_STOP_TIMEOUT` naming the pid to end.

Technical summary: `EngineClient.shutdownConnectedDaemon` races the stop request (including the connect and handshake before it) against `ENGINE_STOP_WAIT_MS`, then falls through to the existing pid-file wait, which names the process.
