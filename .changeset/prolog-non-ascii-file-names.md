---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A source file with a non-ASCII name no longer breaks `kibi sync` and `kibi check` when no locale is set.** With `LANG` and `LC_ALL` unset (CI containers, cron, many hook environments), a symbol record whose `sourceFile` held a character such as `ü` made the engine's status query fail, and every later sync and check ended with "Kibi engine is attached to a stale branch generation". The SWI-Prolog process now uses a UTF-8 character-type locale when the system has one (C.UTF-8, else en_US.UTF-8, else UTF-8, which is what macOS offers), so file names are converted the way its text already was.

Technical summary: `PROLOG_UTF8_STREAMS_GOAL` tries `C.UTF-8`, `en_US.UTF-8` and `UTF-8` with `setlocale(ctype, _, Locale)` and keeps the first the system accepts. SWI-Prolog converts file names with the C library's locale, and under the POSIX locale `exists_file/1` raised a representation error for `src/ünï.ts`, which `status:kb_status_json` reached through the manifest's source files.
