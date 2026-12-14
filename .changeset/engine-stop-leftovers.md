---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi engine stop` and `kibi sync` no longer fail on an engine that is gone or only slow.** When the engine had already exited and left its pid file or socket behind, a stop waited five seconds and failed; those files are now cleared at once. An engine that is still saving a large store keeps being waited for (up to a minute) while it shows progress. A stop that really times out, or an engine another Kibi install keeps restarting on a different version, now ends with `ENGINE_STOP_TIMEOUT` or `ENGINE_RUNTIME_MISMATCH` and says which process to end or to update, instead of an unexplained exception. `kibi sync` replaces a mismatched engine up to three times before it gives up.
