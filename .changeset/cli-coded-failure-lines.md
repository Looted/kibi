---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A failing command names its error code.** A command that fails with a Kibi
error code now ends with one line on stderr, `Error [<CODE>]: <message>`, and
exit status 1, so two failures of the same status are told apart by their code
rather than by their prose; a failure with no Kibi code keeps its bare message.
`kibi engine stop` against an engine that never answers ends with
`Error [ENGINE_STOP_TIMEOUT]: …` naming the pid to end, as the 2026.12.2
release notes described. <!-- test: packages/cli/tests/consumer/engine-peer-state.test.ts::a peer that accepts the connection and never replies -->

The CLI's generic failure printer (`exitCodeFromCliFailure`) printed
`error.message` for every failure, including the ones that carry a Kibi code,
while a few paths printed `Error [CODE]: message` by hand. It now reads the code
through `codedErrorOf` and prints the form those paths print, which the child
process `kibi check --changed` already parses back out of a stderr line.

<!-- differential: upgrade-engine-stop-silent-engine -->
