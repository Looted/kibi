# Kibi search rerank plugin

This package provides the `kibi.search-rerank.v1` capability. After `kb_search` has fused its word and meaning rankings, a cross-encoder reads the question next to each of the ten leading decision cards and reorders them. A first stage that is already clear is left as it is. The reranker only reorders cards; it never adds or removes one and never takes part in `kb_check` or proofs.

A question of more than 96 of the model's tokens leaves too little room for a card's text, so such a search is neither reordered nor labelled. A loaded model that scores nothing for ten minutes is released and loaded again on the next search that needs it.

A `kibi search` command ends after one search, so the model is kept by the Kibi engine that already runs for the workspace and branch: the first search after it starts loads the model there, and later commands, hook searches and MCP searches reuse it. No setting or agent host is involved. When there is no engine, it is of another version or plugin build, it refuses the batch, or it does not answer within five seconds, the search loads and scores in its own process, with the same scores.

Costs and isolation:

- **Memory.** The loaded model takes about 0.6 GB (measured on Linux x64). The engine holds it until ten minutes after the last batch it scored; a search that scores in its own process holds it only while that process runs, or for ten idle minutes in a long-running one.
- **A child process.** The engine loads the model in a child process that it starts on the first batch and ends after those ten minutes or when it stops. The native runtime scores on the thread that calls it, so this keeps the engine's other requests from waiting for a batch, and a crash in the runtime fails only that batch.
- **One batch at a time.** Batches wait in a queue. One that would not be scored within the five seconds is refused at once, and one whose asker is gone is dropped.

It ships with Kibi and is on by default. It acts only where all of these hold, and otherwise the search answers as it did without it:

- the meaning ranking of a search hints provider was fused in (a search with `hints: false`, or a project that declined the hints plugin, ranks by words alone);
- the ONNX runtime has a build for the platform: Linux and Windows on x64 and arm64, macOS on arm64 (version 1.31.1 has none for Intel Macs);
- the runtime and the model are in the user's cache.

Installing Kibi installs neither. The first search downloads both in a background process and answers without them; a search never waits for a download. They go to `$XDG_CACHE_HOME/kibi` or `~/.cache/kibi`:

| What | From | Verified by | Downloaded | Kept |
| --- | --- | --- | --- | --- |
| Model and tokenizer | Hugging Face, one revision | SHA-256 per file | about 96 MB | about 96 MB |
| `onnxruntime-node` and `onnxruntime-common` 1.31.1 | `registry.npmjs.org` | sha512 per tarball | about 115 MB | 26 to 48 MB |

Both tarballs are verified before anything is unpacked, only the JavaScript and this platform's CPU binaries are written, and no install script runs, so no CUDA library is fetched. The package manager's registry setting does not apply to this download. A failed download is tried again after six hours. CI runs and test runs never start one. `kibi doctor` says which of these states applies.

Turn it off with `KIBI_SEARCH_RERANK=0` in the environment or in `~/.config/kibi/env` (a project's `.env.kibi` cannot set it), or per project:

```json
{
  "kibi": {
    "declinedPlugins": ["@getkibi/plugin-search-rerank"]
  }
}
```

`KIBI_SEARCH_RERANK=1` also allows it in CI and test runs.

## Confidence label

An answer also carries an advisory label: `governing`, `weak` or `low confidence`. It comes from a small logistic model (`assets/s4-bands.json`) over the scores of the fifteen leading cards, compared with the best scores that up to twenty of the knowledge base's own requirement titles get from requirements of other areas. A requirement's area is the first segment of its subject key, or else of its id, after the segments nearly every key shares. Those pairs are scored in the background after the first search of a changed knowledge base; until at least ten are scored a fixed prior stands in, so every search is labelled. When a search names files, each is read as its path from the workspace root (a file name that isn't its path from the workspace root, or a path outside the workspace, names none; a file at the root is named by its bare name), and a leading requirement implemented in one of them raises the label: `low confidence` to `weak` for any of the first three cards, and `weak` to `governing` for the first card when the probability that no rule applies is below 0.5. A file with no linked requirement lowers nothing. The label never hides a result, and `low confidence` is not evidence that nothing governs the question.
