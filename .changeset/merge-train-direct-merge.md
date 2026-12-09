---
"@getkibi/cli": minor
---

<!-- release: new -->

**Merge train lands a lone up-to-date pull request directly.** The merge train action now merges a lone boarded pull request straight into the base branch when its head already contains the base tip, instead of opening a train pull request that repeats the same CI and proof. Landing a single up-to-date pull request no longer takes a second full proof run: the push to the base branch reuses that pull request's own proof when its tree and canonical snapshot match. A train is still assembled when the pull request is behind the base, when several are boarded, when a train is open, or when `train-checks` are configured; set the new `direct-merge: "false"` input to always assemble a train.

The action merges through the merge API with `merge_method: "merge"`, pinned to the head whose required checks passed, and checks the base tip once more just before so a base that moved leaves the pull request for the next run. `MERGE_TRAIN_DIRECT` (the `direct-merge` input, default `true`) turns it off. `scripts/ci-proof-reuse.ts decide-train` gains `assessDirectProofReuse`: a develop push reuses the successful `pull_request` proof run of its second parent only when the attestation names that head, records the pushed commit's git tree, and holds the same canonical snapshot; the train path is unchanged.
