/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/*
 * Which sources kibi-plugin-treesitter would read for a project: the one fit
 * rule bootstrap planning, `kibi doctor` and the plugin offer share.
 */

import {
  generatedSourceFiles,
  kbReferencedFiles,
} from "./generated-sources.js";

/**
 * Languages whose references a qualified plugin reads (kibi-plugin-treesitter
 * through kibi.reference-extractor.v1). Kibi itself runs nothing for them.
 */
export const PLUGIN_REFERENCE_LANGUAGES = [
  { name: "Go", pattern: /\.go$/i },
  { name: "Java", pattern: /\.java$/i },
  { name: "C#", pattern: /\.cs$/i },
  { name: "Rust", pattern: /\.rs$/i },
  { name: "PHP", pattern: /\.php$/i },
  { name: "C", pattern: /\.[ch]$/i },
  { name: "Bash", pattern: /\.(?:bash|sh)$/i },
  { name: "Terraform/HCL", pattern: /\.(?:tf|hcl)$/i },
] as const;

/**
 * The data-only kibi-lang-* packs kibi-plugin-treesitter reads these
 * languages with, by the file extensions its catalog maps to them. Every
 * grammar ships in a pack; `.pl` counts as SWI-Prolog here.
 */
export const PLUGIN_LANGUAGE_PACKS = [
  { pack: "@getkibi/lang-go", name: "Go", pattern: /\.go$/i },
  { pack: "@getkibi/lang-rust", name: "Rust", pattern: /\.rs$/i },
  { pack: "@getkibi/lang-java", name: "Java", pattern: /\.java$/i },
  { pack: "@getkibi/lang-csharp", name: "C#", pattern: /\.cs$/i },
  { pack: "@getkibi/lang-php", name: "PHP", pattern: /\.php$/i },
  { pack: "@getkibi/lang-c", name: "C", pattern: /\.c$/i },
  {
    pack: "@getkibi/lang-cpp",
    name: "C++",
    pattern: /\.(?:cc|cpp|cxx|hh|hpp|hxx)$/i,
  },
  { pack: "@getkibi/lang-bash", name: "Bash", pattern: /\.(?:bash|sh)$/i },
  { pack: "@getkibi/lang-ruby", name: "Ruby", pattern: /\.rb$/i },
  { pack: "@getkibi/lang-gdscript", name: "GDScript", pattern: /\.gd$/i },
  { pack: "@getkibi/lang-kotlin", name: "Kotlin", pattern: /\.kts?$/i },
  { pack: "@getkibi/lang-swift", name: "Swift", pattern: /\.swift$/i },
  { pack: "@getkibi/lang-dart", name: "Dart", pattern: /\.dart$/i },
  { pack: "@getkibi/lang-lua", name: "Lua", pattern: /\.lua$/i },
  { pack: "@getkibi/lang-scala", name: "Scala", pattern: /\.(?:scala|sc)$/i },
  { pack: "@getkibi/lang-elixir", name: "Elixir", pattern: /\.exs?$/i },
  {
    pack: "@getkibi/lang-powershell",
    name: "PowerShell",
    pattern: /\.(?:ps1|psm1)$/i,
  },
  { pack: "@getkibi/lang-zig", name: "Zig", pattern: /\.zig$/i },
  { pack: "@getkibi/lang-objc", name: "Objective-C", pattern: /\.m$/i },
  { pack: "@getkibi/lang-objcpp", name: "Objective-C++", pattern: /\.mm$/i },
  {
    pack: "@getkibi/lang-hcl",
    name: "Terraform/HCL",
    pattern: /\.(?:tf|hcl)$/i,
  },
  { pack: "@getkibi/lang-python", name: "Python", pattern: /\.pyi?$/i },
  {
    pack: "@getkibi/lang-prolog",
    name: "SWI-Prolog",
    pattern: /\.(?:pl|plt)$/i,
  },
] as const;

const NOT_PRODUCTION =
  /(?:^|\/)(?:node_modules|dist|build|target|bin|obj|vendor|coverage|tests?|__tests__|e2e|fixtures?)\/|^\.kb\/|(?:_test\.go|Tests?\.(?:java|cs)|\.(?:test|spec)\.[^/]+)$/i;

/**
 * Which tracked files a tool generated and which of those the KB uses. A
 * generated file counts toward a pack only when the KB references it.
 */
export type PackRelevance = Readonly<{
  /** Files marked generated or vendored, or opening with a generator marker. */
  generated?: ReadonlySet<string>;
  /** Generated files a tracked KB file names (a symbol, a proof contract). */
  referenced?: ReadonlySet<string>;
}>;

/** The pack that reads `file`, if any. */
function languagePackFor(file: string): string | null {
  return (
    PLUGIN_LANGUAGE_PACKS.find((language) => language.pattern.test(file))
      ?.pack ?? null
  );
}

/**
 * The generated files among the tracked sources a pack would read, and the
 * ones the tracked KB names. Reads `.gitattributes` through git, the first
 * lines of those sources and the tracked `.kb/` text.
 */
export function workspacePackRelevance(
  workspaceRoot: string,
  files: readonly string[],
  config: Readonly<{ generatedPaths?: readonly string[] }> = {},
): Required<PackRelevance> {
  const candidates = files.filter(
    (file) => !NOT_PRODUCTION.test(file) && languagePackFor(file) !== null,
  );
  const generated = generatedSourceFiles(workspaceRoot, candidates, {
    ...(config.generatedPaths ? { patterns: config.generatedPaths } : {}),
  });
  return {
    generated,
    referenced: kbReferencedFiles(
      workspaceRoot,
      files.filter((file) => file.startsWith(".kb/")),
      [...generated],
    ),
  };
}

/**
 * The production sources the plugin reads, by language. Tests, build output
 * and packs the project declined do not count, and a generated file counts
 * only when the KB references it. `references` are the languages source proofs
 * read only through the plugin; `packs` are those a grammar pack reads, where
 * `.pl` alone is shared with Perl, so Prolog counts only with a `.plt` file or
 * a `pack.pl`. `declinedPacks` are full package names.
 */
export function sourceFit(
  files: readonly string[],
  declinedPacks: ReadonlySet<string | null> = new Set(),
  relevance: PackRelevance = {},
) {
  const generated = relevance.generated ?? new Set<string>();
  const referenced = relevance.referenced ?? new Set<string>();
  const production = files.filter((file) => {
    if (NOT_PRODUCTION.test(file)) return false;
    // A file no pack reads (null) is never declined.
    if (declinedPacks.has(languagePackFor(file))) return false;
    return !generated.has(file) || referenced.has(file);
  });
  const read = <T extends { readonly pattern: RegExp }>(
    languages: readonly T[],
  ) =>
    languages
      .map((language) => ({
        ...language,
        found: production.filter((file) => language.pattern.test(file)),
      }))
      .filter((language) => language.found.length > 0);
  return {
    references: read(PLUGIN_REFERENCE_LANGUAGES),
    packs: read(PLUGIN_LANGUAGE_PACKS).filter(
      (language) =>
        language.pack !== "@getkibi/lang-prolog" ||
        language.found.some((file) =>
          /(?:\.plt|(?:^|\/)pack\.pl)$/i.test(file),
        ),
    ),
  };
}
