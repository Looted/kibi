---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi engine stop` after a killed daemon no longer blames another runtime directory.** When the daemon was killed, its SWI-Prolog child briefly still held the branch store and the command told the person to stop the engine from a different `KIBI_RUNTIME_DIR`. It now waits up to three seconds for that orphaned process to exit and, if it stays, says it belongs to an engine that is no longer running.

Technical summary: `engineStopCommand` treats a lock holder that is a `swipl` process whose parent is gone as an orphan; other holders keep the runtime-directory message.
