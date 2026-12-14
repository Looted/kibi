---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi migrate` no longer leaves the first releases' `.kb/` ignore line in place after moving the knowledge under `.kb/`.** The earliest releases wrote `.gitignore` with a bare `.kb/` line and no re-includes. Migrate only dropped that fence when the re-include lines were there too, so after the move every requirement, scenario and test sat under an ignored folder: `git add .kb`, which the migration's own warning recommends, was refused. A legacy storage move now drops the bare fence as well. A repository that already has the canonical layout keeps a `.kb/` line it wrote itself.
