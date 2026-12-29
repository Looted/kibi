---
"@getkibi/lang-bash": patch
"@getkibi/lang-gdscript": patch
"@getkibi/lang-php": patch
"@getkibi/lang-powershell": patch
"@getkibi/lang-prolog": patch
"@getkibi/lang-ruby": patch
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**Kibi now reads more valid Bash, Ruby, PHP, SWI-Prolog, GDScript and PowerShell.** Update each of these grammar packs together with `@getkibi/plugin-treesitter`. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads Bash arithmetic bases, substrings and tests -->

### Technical summary

- Bash: a plain expansion as a number base or a substring offset, `&&` or `||` after a test made with `=` in `[[ ]]`, and a regex that starts with a quoted part and goes on, where the quoted part holds only text, `$name` or `${name}` and the rest holds no quote or substitution. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads Bash arithmetic bases, substrings and tests -->
- Ruby: a symbol of any character past ASCII, such as `:☠`. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads a Ruby symbol of any character -->
- PHP: a reserved word as a bare key inside a string, as in `"$frame[class]"`. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads a reserved word as a key inside a PHP string -->
- SWI-Prolog: `a|b` as an argument, and a declared symbol operator before a variable, such as `~A`. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads a Prolog bar in an argument and a declared prefix operator -->
- GDScript: a comment at the start of a line before an indented `else`, `elif` or `match` arm. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads GDScript after a comment at the start of a line -->
- GDScript: `onready` as a name. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads onready as a GDScript name -->
- PowerShell: the `-cin`, `-iin`, `-cnotin` and `-inotin` operators. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads PowerShell case-sensitive containment operators -->
- PowerShell: a block comment with a quote or a brace inside `using module @{ ... }`, which could drop every name of the file. <!-- test: packages/plugin-treesitter/tests/grammar-gaps.test.ts::reads past a comment inside a using module specification -->
