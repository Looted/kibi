---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A frozen engine, a value-and-type declaration and the merge driver no longer leave Kibi stuck.** A command that talks to an engine that accepts the connection but never answers (a stopped or wedged process) now ends after five seconds with `ENGINE_UNRESPONSIVE`, naming the engine's pid and `kibi engine stop`, instead of waiting forever; long queries still have no deadline. `kibi engine stop` on such a peer that left no pid file ends with `ENGINE_STOP_TIMEOUT`, says it could not confirm the stop and names the socket, instead of printing "Kibi engine stopped". For a value and a type of one name (`export const X = z.object(...)` with `export type X = z.infer<typeof X>`), the commit gate and `kibi review-firm-edit` now read one symbol spanning both, so a review clears an edit of either half, deleting the type is a firm edit, and a plain comment in either half is skipped like anywhere else. `kibi hooks install` checks that a merge-driver command prints Kibi's own version line (Yarn's `exec` printed its own and exited 0).
