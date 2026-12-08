---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

`kibi record` and `kb_upsert` with `implementedBy` now link Go, Python, Rust and other non-TypeScript symbols. They ask the project's active symbol-extractor plugin, such as `@getkibi/plugin-treesitter`, and name each declaration as `kibi sync` does, instead of refusing it as unknown. When no plugin reads the language, the refusal says which plugin to activate in `package.json`.
