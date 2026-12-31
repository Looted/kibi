import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TreeSitterLanguage } from "./catalog.js";

/**
 * Every grammar ships in a data-only language pack (kibi-lang-python,
 * kibi-lang-go, kibi-lang-prolog, ...), so a project installs only the
 * languages it uses and every language is handled the same way. A catalog
 * entry without a pack would be read from the plugin's own assets. This release's catalog pins each pack's version and the
 * SHA-256 of every grammar file in it, so a pack is used only when its bytes
 * are the ones this release was qualified with. A missing or different pack
 * refuses the file and names the install line; it is never skipped.
 */

export const LANGUAGE_PACK_MISSING = "TREESITTER_LANGUAGE_PACK_MISSING";
export const LANGUAGE_PACK_MISMATCH = "TREESITTER_LANGUAGE_PACK_MISMATCH";
export const LANGUAGE_PACK_VERSION = "TREESITTER_LANGUAGE_PACK_VERSION";

export type LanguagePackCode =
  | typeof LANGUAGE_PACK_MISSING
  | typeof LANGUAGE_PACK_MISMATCH
  | typeof LANGUAGE_PACK_VERSION;

interface CatalogLanguage {
  readonly id: string;
  readonly asset: string;
  readonly assetBytes: number;
  readonly assetSha256: string;
  readonly pack?: string;
  readonly packVersion?: string;
}

interface Catalog {
  readonly pluginVersion: string;
  readonly languages: readonly CatalogLanguage[];
}

const LABELS: Readonly<Record<TreeSitterLanguage, string>> = {
  python: "Python",
  go: "Go",
  rust: "Rust",
  java: "Java",
  csharp: "C#",
  php: "PHP",
  c: "C",
  cpp: "C++",
  bash: "Bash",
  ruby: "Ruby",
  gdscript: "GDScript",
  kotlin: "Kotlin",
  swift: "Swift",
  dart: "Dart",
  lua: "Lua",
  scala: "Scala",
  elixir: "Elixir",
  powershell: "PowerShell",
  zig: "Zig",
  objc: "Objective-C",
  objcpp: "Objective-C++",
  terraform: "Terraform",
  hcl: "HCL",
  prolog: "SWI-Prolog",
};

let catalog: Catalog | undefined;

function readCatalog(): Catalog {
  catalog ??= JSON.parse(
    readFileSync(new URL("../catalog.json", import.meta.url), "utf8"),
  ) as Catalog;
  return catalog;
}

function entryOf(language: TreeSitterLanguage): CatalogLanguage {
  const entry = readCatalog().languages.find((item) => item.id === language);
  if (entry === undefined)
    throw new Error(`catalog.json has no entry for ${language}`);
  return entry;
}

export interface LanguagePack {
  readonly package: string;
  readonly version: string;
}

/** The pack a language's grammar ships in, or undefined when it is built in. */
export function languagePackOf(
  language: TreeSitterLanguage,
): LanguagePack | undefined {
  const entry = entryOf(language);
  return entry.pack === undefined || entry.packVersion === undefined
    ? undefined
    : { package: entry.pack, version: entry.packVersion };
}

/** Every pack this release knows, with the languages each one carries. */
export function languagePacks(): readonly (LanguagePack & {
  readonly languages: readonly string[];
})[] {
  const packs = new Map<string, LanguagePack & { languages: string[] }>();
  for (const entry of readCatalog().languages) {
    if (entry.pack === undefined || entry.packVersion === undefined) continue;
    const pack = packs.get(entry.pack) ?? {
      package: entry.pack,
      version: entry.packVersion,
      languages: [],
    };
    pack.languages.push(entry.id);
    packs.set(entry.pack, pack);
  }
  return [...packs.values()];
}

export class LanguagePackError extends Error {
  constructor(
    readonly code: LanguagePackCode,
    message: string,
  ) {
    super(message);
    this.name = "LanguagePackError";
  }
}

const LOCKFILE_INSTALLS: ReadonlyArray<readonly [string, string]> = [
  ["pnpm-lock.yaml", "pnpm add -D"],
  ["yarn.lock", "yarn add -D"],
  ["bun.lock", "bun add -d"],
  ["bun.lockb", "bun add -d"],
  ["package-lock.json", "npm install --save-dev"],
];

/**
 * The dev-dependency install command of the project at `root` (or above it,
 * where a workspace keeps its lockfile), so a pnpm, Yarn or Bun project is
 * not told to run npm and end up with a second lockfile.
 */
export function devInstallLine(root: string, spec: string): string {
  let dir = root;
  for (;;) {
    for (const [lockfile, command] of LOCKFILE_INSTALLS)
      if (existsSync(join(dir, lockfile))) return `${command} ${spec}`;
    const parent = dirname(dir);
    if (parent === dir) return `npm install --save-dev ${spec}`;
    dir = parent;
  }
}

function installLine(pack: LanguagePack): string {
  return devInstallLine(process.cwd(), `${pack.package}@${pack.version}`);
}

/**
 * The unscoped name a pack was published under before the @getkibi scope
 * (`@getkibi/lang-go` -> `kibi-lang-go`). Projects that ran `npm update`
 * after the move still have that package: its grammar bytes are the same,
 * and they are checked against this release's digest before use.
 */
export function legacyPackName(packageName: string): string | undefined {
  return packageName.startsWith("@getkibi/")
    ? `kibi-${packageName.slice("@getkibi/".length)}`
    : undefined;
}

interface ResolvedManifest {
  readonly path: string;
  readonly name: string;
}

const resolvedManifests = new Map<string, ResolvedManifest>();

function existingManifest(
  resolvers: readonly NodeJS.Require[],
  name: string,
): string | undefined {
  for (const resolver of resolvers) {
    let manifestPath: string | undefined;
    try {
      manifestPath = resolver.resolve(`${name}/package.json`);
    } catch {
      manifestPath = undefined;
    }
    // Node keeps resolved paths for the life of the process, so a path to a
    // removed pack can still come back; it counts as not installed.
    if (manifestPath !== undefined && existsSync(manifestPath))
      return manifestPath;
  }
  return undefined;
}

function resolveManifest(
  language: TreeSitterLanguage,
  pack: LanguagePack,
): ResolvedManifest {
  // A long-lived host can see a pack uninstalled after the first read, so a
  // cached path is used only while the manifest is still there.
  const cached = resolvedManifests.get(pack.package);
  if (cached !== undefined && existsSync(cached.path)) return cached;
  resolvedManifests.delete(pack.package);
  const fromPlugin = createRequire(import.meta.url);
  const scoped = existingManifest([fromPlugin], pack.package);
  if (scoped !== undefined) {
    const found = { path: scoped, name: pack.package };
    resolvedManifests.set(pack.package, found);
    return found;
  }
  // The unscoped pack is a dependency of the project, which a strict layout
  // (pnpm) does not expose to the plugin, so look from the project too.
  const legacy = legacyPackName(pack.package);
  const legacyPath =
    legacy === undefined
      ? undefined
      : existingManifest(
          [fromPlugin, createRequire(join(process.cwd(), "package.json"))],
          legacy,
        );
  if (legacy !== undefined && legacyPath !== undefined) {
    const found = { path: legacyPath, name: legacy };
    resolvedManifests.set(pack.package, found);
    return found;
  }
  throw new LanguagePackError(
    LANGUAGE_PACK_MISSING,
    `${LABELS[language]} files need ${pack.package} ${pack.version}, which is not installed. Run: ${installLine(pack)}`,
  );
}

/** The installed root of a language's pack; throws a LanguagePackError. */
function packRoot(language: TreeSitterLanguage, pack: LanguagePack): string {
  const resolved = resolveManifest(language, pack);
  // The manifest is re-read on every call so an upgrade in place is seen.
  const manifest = JSON.parse(readFileSync(resolved.path, "utf8")) as {
    name?: unknown;
    version?: unknown;
  };
  const root = dirname(resolved.path);
  if (resolved.name !== pack.package) {
    // An unscoped pack of any version is used when its grammar is the one
    // this release pins; its version number says nothing about the bytes.
    if (manifest.name === resolved.name && grammarMatches(language, root))
      return root;
    throw new LanguagePackError(
      LANGUAGE_PACK_VERSION,
      `${PLUGIN_NAME} ${readCatalog().pluginVersion} reads ${LABELS[language]} with ${pack.package} ${pack.version}; the installed ${resolved.name} ${String(manifest.version)} does not carry that grammar. Run: ${installLine(pack)}`,
    );
  }
  if (manifest.name !== pack.package || manifest.version !== pack.version)
    throw new LanguagePackError(
      LANGUAGE_PACK_VERSION,
      `${PLUGIN_NAME} ${readCatalog().pluginVersion} reads ${LABELS[language]} with ${pack.package} ${pack.version}, but ${String(manifest.version)} is installed. Run: ${installLine(pack)}`,
    );
  return root;
}

const PLUGIN_NAME = "@getkibi/plugin-treesitter";

function digestMatches(entry: CatalogLanguage, bytes: Uint8Array): boolean {
  return (
    bytes.byteLength === entry.assetBytes &&
    createHash("sha256").update(bytes).digest("hex") === entry.assetSha256
  );
}

function grammarMatches(language: TreeSitterLanguage, root: string): boolean {
  const entry = entryOf(language);
  const file = join(root, entry.asset);
  return existsSync(file) && digestMatches(entry, readFileSync(file));
}

/**
 * Why a language cannot be read here, or undefined when its grammar is built
 * in or its pack is installed at the pinned version. Bytes are checked when
 * the worker loads the grammar.
 */
export function languagePackProblem(
  language: TreeSitterLanguage,
): { readonly code: string; readonly message: string } | undefined {
  const pack = languagePackOf(language);
  if (pack === undefined) return undefined;
  try {
    packRoot(language, pack);
    return undefined;
  } catch (error) {
    if (error instanceof LanguagePackError)
      return { code: error.code, message: error.message };
    throw error;
  }
}

/**
 * The grammar to load: the built-in asset's path, or a pack's bytes after
 * their SHA-256 matched the digest this release pins.
 */
export function grammarSource(
  language: TreeSitterLanguage,
): string | Uint8Array {
  const entry = entryOf(language);
  const pack = languagePackOf(language);
  if (pack === undefined)
    return fileURLToPath(new URL(`../${entry.asset}`, import.meta.url));
  const bytes = readFileSync(join(packRoot(language, pack), entry.asset));
  if (!digestMatches(entry, bytes))
    throw new LanguagePackError(
      LANGUAGE_PACK_MISMATCH,
      `${pack.package}/${entry.asset} is not the ${LABELS[language]} grammar ${PLUGIN_NAME} ${readCatalog().pluginVersion} was qualified with (sha256 ${entry.assetSha256}). Reinstall it: ${installLine(pack)}`,
    );
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
