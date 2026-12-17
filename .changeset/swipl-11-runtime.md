---
"@getkibi/core": patch
"@getkibi/swipl": minor
"@getkibi/swipl-linux-x64-gnu": minor
"@getkibi/swipl-linux-arm64-gnu": minor
"@getkibi/swipl-darwin-arm64": minor
"@getkibi/swipl-darwin-x64": minor
"@getkibi/swipl-win32-x64": minor
---

<!-- release: internal -->

**Bundled SWI-Prolog 11.0.3.** The bundled Prolog runtime moves from SWI-Prolog 10.0.2 to 11.0.3 on every platform. Knowledge bases, check results and generated case ids are unchanged.

Technical summary: source and Windows installer pins move to 11.0.3, the macOS mtime patch is rebased, and the Windows payload trim list follows the 11.0.3 installer layout. What-if analysis and the contradiction preview now roll their transactions back by failing instead of throwing, which SWI-Prolog 11.0.2 and older abort on.
