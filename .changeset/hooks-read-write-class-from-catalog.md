---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-vibe": patch
"kibi-antigravity": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**Every host's hooks count each requirement-writing route as a record.** <!-- test: test/host-matrix/host-matrix.test.ts::every host in HOST_CAPABILITIES counts every KB-writing operation of the catalog through its hook runner, or selects it with its matcher --> Hooks now take what a call writes from a class declared on each operation (`kb_apply_plan`, `kb_record` and an applied `kb_supersede` record a requirement; `kb_delete` and `kb_ingest_proof` write the KB without recording one), instead of testing tool names, so a session that recorded a requirement through one of those routes is no longer told it recorded nothing. Vibe's post-tool matcher and edit guard follow the same list.
