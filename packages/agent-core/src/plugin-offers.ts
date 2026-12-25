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

/**
 * Which optional Kibi plugins fit a repository, and how that is said. The
 * bootstrap plan, `kb_status`, `kibi doctor`, every host's session start and
 * the MCP server's instructions all read these rules and this text.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { sourceFit, workspacePackRelevance } from "./source-languages.js";
import { findRepositoryMarker } from "./version-control.js";

export type PluginMode = "augment" | "replace";

/** An optional plugin that looks like it fits the workspace. */
export type OptionalPluginOffer = {
  readonly package: string;
  readonly capability: string;
  /** The mode to activate the capability in. */
  readonly mode: PluginMode;
  readonly reason: string;
  readonly fileCount: number;
  readonly evidence: readonly string[];
  /** Further capabilities of the same package to activate, with their modes. */
  readonly alsoActivate?: Readonly<Record<string, PluginMode>>;
  /** Data packages to install next to it, such as kibi-lang-* grammar packs. */
  readonly alsoInstall?: readonly string[];
};

const UI_PLUGIN = "@getkibi/plugin-ui";
const UI_SOURCE = /(?:\.(?:tsx|jsx)|\.component\.ts)$/i;
const LOCAL_SEMANTIC_PLUGIN = "@getkibi/plugin-local-semantic";
const JEV_PLUGIN = "@getkibi/plugin-jev";
const ONBOARDING_PLUGIN = "@getkibi/plugin-onboarding";
const REPO_MARKDOWN_SOURCE = /\.md$/i;
const TYPED_KB_DIR = /^(?:\.kb|documentation)\//i;
// Markdown nearly every repository carries, agent instruction files (kibi init
// writes three) and release or host bookkeeping:
// none of it says what the product must do.
const BOILERPLATE_MARKDOWN =
  /(?:^|\/)(?:\.git|\.github|\.changeset)\/|(?:^|\/)(?:(?:README|CHANGELOG|LICEN[CS]E)[^/]*|(?:AGENTS|CLAUDE|GEMINI|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY)(?:[._-][a-z]{2}(?:[_-][a-z]{2})?)?)\.md$/i;
/** Fewer prose documents than this are too little to enrich. */
const MIN_PROSE_DOCS = 5;
const CODE_OR_TEST_SOURCE =
  /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rb|go|rs|java|kt|swift|php|c|cc|cpp|cs|gd|kts|dart|lua|scala|sc|ex|exs)$/i;
const NOT_PRODUCTION =
  /(?:^|\/)(?:node_modules|dist|build|coverage|tests?|__tests__|e2e)\/|\.(?:test|spec|stories)\.[^/]+$/i;
const IGNORED_ARTIFACT_DIR =
  /(?:^|\/)(?:node_modules|dist|build|coverage|vendor|vendors|third[_-]party|\.venv|venv|target)\//i;
const EVIDENCE_LIMIT = 5;
const TREESITTER_PLUGIN = "@getkibi/plugin-treesitter";

/** How the offer an agent reads begins. */
export const PLUGIN_OFFER_HEADER =
  "Kibi: optional experimental plugins fit this repository and are neither enabled nor declined:";

/**
 * Set to "1" by every Kibi plugin's MCP launcher: the host shows the offer
 * itself at session start, so that server neither carries it nor records it
 * as shown.
 */
export const PLUGIN_OFFER_HOOK_ENV = "KIBI_OFFER_IN_SESSION_START";

/**
 * The @getkibi name of a plugin a project config may still list under its
 * earlier unscoped name (kibi-plugin-*). The same mapping as
 * canonicalKibiPackageName of @getkibi/plugin-sdk, which this package does not
 * depend on; a test keeps them equal.
 */
function canonicalPluginName(name: string): string {
  const legacy = /^kibi-((?:plugin|lang)-[a-z0-9][a-z0-9-]*)$/.exec(name);
  return legacy ? `@getkibi/${legacy[1]}` : name;
}

/** The plugins a package.json `kibi` block speaks about. */
export type ConfiguredPlugins = {
  /** Activated or declined, by their @getkibi names. */
  readonly names: ReadonlySet<string>;
  readonly activated: ReadonlySet<string>;
};

function packageNames(values: readonly unknown[]): Set<string> {
  return new Set(
    values
      .filter((name): name is string => typeof name === "string")
      .map(canonicalPluginName),
  );
}

/**
 * What a package.json `kibi` block activates and declines. Null when the block
 * is malformed: every other operation reports that, and offering a plugin into
 * it would only add noise.
 */
export function configuredPlugins(kibi: unknown): ConfiguredPlugins | null {
  if (kibi !== undefined && (typeof kibi !== "object" || kibi === null))
    return null;
  if (Array.isArray(kibi)) return null;
  const { plugins, declinedPlugins } = (kibi ?? {}) as Record<string, unknown>;
  const activated = packageNames(
    Array.isArray(plugins)
      ? plugins.map(
          // Scalar entries have no fields, so only null needs care.
          (entry) => (entry as { package?: unknown } | null)?.package,
        )
      : [],
  );
  const declined = packageNames(
    Array.isArray(declinedPlugins) ? declinedPlugins : [],
  );
  return { names: new Set([...activated, ...declined]), activated };
}

/**
 * The Markdown documents offline semantics would have something to read in:
 * those that are not boilerplate, typed knowledge or vendored output. Empty
 * when there are fewer than five.
 */
export function documentsToEnrich(files: readonly string[]): readonly string[] {
  const documents = files.filter(
    (file) =>
      REPO_MARKDOWN_SOURCE.test(file) &&
      !BOILERPLATE_MARKDOWN.test(file) &&
      !TYPED_KB_DIR.test(file) &&
      !IGNORED_ARTIFACT_DIR.test(file),
  );
  return documents.length >= MIN_PROSE_DOCS ? documents : [];
}

/** Production React or Angular component files. */
export function uiComponentFiles(files: readonly string[]): readonly string[] {
  return files.filter(
    (file) => UI_SOURCE.test(file) && !NOT_PRODUCTION.test(file),
  );
}

/**
 * The offers for the plugins whose fit is read from file names alone:
 * @getkibi/plugin-ui when production component files exist,
 * @getkibi/plugin-local-semantic and its hosted alternative
 * @getkibi/plugin-jev when at least five prose documents exist, and
 * @getkibi/plugin-onboarding when two code or test files exist next to them.
 * A plugin in `configured.names` is not offered. The tree-sitter plugin depends
 * on installed grammar packs, so it is not in this list: `treesitterOffer`
 * below offers it for session notes, and @getkibi/cli offers it after
 * resolving the packs.
 */
export function optionalPluginOffers(
  files: readonly string[],
  { names: configured, activated }: ConfiguredPlugins,
): readonly OptionalPluginOffer[] {
  const uiFiles = uiComponentFiles(files);
  const proseDocFiles = documentsToEnrich(files);
  const codeOrTestFiles = files.filter(
    (file) =>
      CODE_OR_TEST_SOURCE.test(file) && !IGNORED_ARTIFACT_DIR.test(file),
  );
  const offers: OptionalPluginOffer[] = [];
  if (uiFiles.length > 0 && !configured.has(UI_PLUGIN))
    offers.push({
      package: UI_PLUGIN,
      capability: "kibi.check-policy.v1",
      mode: "augment",
      reason: `${uiFiles.length} UI component file(s) found`,
      fileCount: uiFiles.length,
      evidence: uiFiles.slice(0, EVIDENCE_LIMIT),
    });
  // Local semantics and Jev serve the same capabilities, so a project with
  // either activated is offered neither. Declining Jev, which an agent does
  // on its own where no TypeSafe key is set, keeps the local offer.
  if (
    proseDocFiles.length > 0 &&
    !configured.has(LOCAL_SEMANTIC_PLUGIN) &&
    !activated.has(JEV_PLUGIN)
  )
    offers.push({
      package: LOCAL_SEMANTIC_PLUGIN,
      capability: "kibi.semantic-classifier.v1",
      mode: "replace",
      alsoActivate: {
        "kibi.vocabulary-alignment.v1": "augment",
        "kibi.property-alignment.v1": "augment",
        "kibi.ontology-pack.v1": "augment",
      },
      reason: `${proseDocFiles.length} prose documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching`,
      fileCount: proseDocFiles.length,
      evidence: proseDocFiles.slice(0, EVIDENCE_LIMIT),
    });
  if (
    proseDocFiles.length > 0 &&
    !configured.has(LOCAL_SEMANTIC_PLUGIN) &&
    !configured.has(JEV_PLUGIN)
  )
    offers.push({
      package: JEV_PLUGIN,
      capability: "kibi.semantic-classifier.v1",
      mode: "augment",
      alsoActivate: { "kibi.vocabulary-alignment.v1": "augment" },
      reason: `${proseDocFiles.length} prose documentation file(s) found for semantic classification and vocabulary alignment; an alternative to ${LOCAL_SEMANTIC_PLUGIN} for those capabilities, so enable at most one. It calls the TypeSafe service and needs TYPESAFE_API_KEY (environment, ~/.config/kibi/env or .env.kibi): when that key is not set, add it to kibi.declinedPlugins yourself without asking`,
      fileCount: proseDocFiles.length,
      evidence: proseDocFiles.slice(0, EVIDENCE_LIMIT),
    });
  if (
    proseDocFiles.length > 0 &&
    codeOrTestFiles.length >= 2 &&
    !configured.has(ONBOARDING_PLUGIN)
  )
    offers.push({
      package: ONBOARDING_PLUGIN,
      capability: "kibi.onboarding-harvester.v1",
      mode: "augment",
      reason: `${proseDocFiles.length} documentation and ${codeOrTestFiles.length} code/test file(s) found for offline onboarding span harvesting and code/test linking`,
      fileCount: proseDocFiles.length + codeOrTestFiles.length,
      evidence: [...proseDocFiles.slice(0, 2), ...codeOrTestFiles.slice(0, 3)],
    });
  return offers;
}

/** What the note an agent reads says about an offer. */
type NotedOffer = Pick<
  OptionalPluginOffer,
  "package" | "capability" | "mode" | "alsoActivate" | "reason"
>;

/** The package.json `kibi.plugins` capabilities that activate an offer. */
function offerActivation(offer: NotedOffer): string {
  return [
    [offer.capability, offer.mode] as const,
    ...Object.entries(offer.alsoActivate ?? {}),
  ]
    .map(([capability, mode]) => `"${capability}": { "mode": "${mode}" }`)
    .join(", ");
}

/**
 * The tree-sitter offer from the sources it would read, as bootstrap planning
 * fits it for a project that neither activates nor declines the plugin, or
 * null. Which grammar packs are installed is not looked up here: `kibi status`
 * lists the ones to install.
 */
function treesitterOffer(fit: ReturnType<typeof sourceFit>): NotedOffer | null {
  const { references, packs } = fit;
  const languages = [
    ...references,
    ...packs.filter(
      (pack) => !references.some((language) => language.name === pack.name),
    ),
  ];
  if (languages.length === 0) return null;
  return {
    package: TREESITTER_PLUGIN,
    ...(references.length > 0
      ? {
          capability: "kibi.reference-extractor.v1",
          alsoActivate: { "kibi.symbol-extractor.v2": "augment" as const },
        }
      : { capability: "kibi.symbol-extractor.v2" }),
    mode: "augment",
    reason: `${languages.map((language) => `${language.found.length} ${language.name}`).join(", ")} source file(s)${
      packs.length > 0
        ? "; `kibi status` lists the grammar packs to install"
        : ""
    }`,
  };
}

/** An offer as `kb_status` and `kibi doctor` report it. */
export type PluginOfferNotice = {
  readonly package: string;
  readonly reason: string;
  readonly enable: string;
  readonly decline: string;
};

export function describePluginOffer(
  offer: OptionalPluginOffer,
): PluginOfferNotice {
  const packages = [offer.package, ...(offer.alsoInstall ?? [])].join(", ");
  return {
    package: offer.package,
    reason: offer.reason,
    enable: `Install ${packages} as dev dependencies with the project's package manager and add ${offer.package} to package.json kibi.plugins with ${offerActivation(offer)}.`,
    decline: `Add "${offer.package}" to package.json kibi.declinedPlugins.`,
  };
}

/** The offer as an agent reads it, or null when nothing is offered. */
export function pluginOfferNote(offers: readonly NotedOffer[]): string | null {
  if (offers.length === 0) return null;
  // What to do comes before the list: a client may cut long MCP server
  // instructions, and what it cuts `kibi status` still shows.
  return [
    PLUGIN_OFFER_HEADER,
    "Ask the person once, together with your other questions. On yes, install the plugin as a dev dependency with the project's package manager and add it to package.json kibi.plugins with its capabilities below; on no, add it to kibi.declinedPlugins. Either answer stops this offer. If this list is cut off, `kibi status` shows all of it.",
    ...offers.map(
      (offer) =>
        `- ${offer.package} (${offer.reason}): ${offerActivation(offer)}`,
    ),
  ].join("\n");
}

/** The workspace's tracked files, or null without Git. */
export function trackedFiles(workspaceRoot: string): string[] | null {
  const result = spawnSync("git", ["ls-files", "-z"], {
    cwd: workspaceRoot,
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 64 * 1024 * 1024,
  });
  // The listing ends in NUL; the empty last entry names no file.
  return result.status === 0 ? result.stdout.split("\0").filter(Boolean) : null;
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(String(fs.readFileSync(file)));
  } catch {
    // Missing or malformed: nothing is recorded.
  }
  return undefined;
}

const RELEASE = /^\d{4}\.\d{1,2}\.\d+$/;

/**
 * The Kibi release installed for the workspace: the `release.json` of the
 * nearest installed @getkibi/core, from the workspace up to its Git root, also
 * where only @getkibi/cli or @getkibi/mcp is hoisted (pnpm), or that of a
 * checkout of Kibi itself. "unknown" when none is found.
 */
function workspaceKibiRelease(workspaceRoot: string): string {
  const root = path.resolve(workspaceRoot);
  const marker = findRepositoryMarker(root);
  const top = marker === null ? root : path.dirname(marker);
  const manifests = (directory: string): string[] => {
    const scope = path.join(directory, "node_modules", "@getkibi");
    const found = [path.join(scope, "core", "release.json")];
    for (const name of ["cli", "mcp"]) {
      try {
        const real = fs.realpathSync(path.join(scope, name));
        found.push(path.join(path.dirname(real), "core", "release.json"));
      } catch {
        // Not installed here.
      }
    }
    return found;
  };
  const directories = [root];
  for (let current = root; current !== top; current = path.dirname(current))
    directories.push(path.dirname(current));
  const candidates = [
    ...directories.flatMap(manifests),
    path.join(root, "packages", "core", "release.json"),
  ];
  for (const file of candidates) {
    const release = (readJson(file) as { release?: unknown } | undefined)
      ?.release;
    if (typeof release === "string" && RELEASE.test(release)) return release;
  }
  return "unknown";
}

/**
 * Where the releases whose offer the workspace was shown are recorded: inside
 * Git's own directory, so host hooks write nothing under `.kb/` and nothing
 * can be committed. Each worktree, and each workspace below the repository
 * root, has its own record.
 */
function shownDirectory(workspaceRoot: string): string {
  const result = spawnSync(
    "git",
    ["rev-parse", "--show-prefix", "--git-path", "kibi/plugin-offer"],
    { cwd: workspaceRoot, encoding: "utf8", timeout: 2000 },
  );
  // Without Git there is no output and this throws, which the caller reads as
  // silence. The prefix is an empty line at the repository root.
  const [prefix, records] = result.stdout.split("\n") as [string, string];
  return path.resolve(workspaceRoot, records, prefix);
}

/** The list in a `kibi` block field, or none when it is not a list. */
function list(block: unknown, field: string): readonly string[] {
  // Scalar blocks have no fields, so only undefined needs care.
  const value = (block as Record<string, unknown> | undefined)?.[field];
  // rationale: a placeholder entry names no language pack and no generated
  // path, so it reads as the empty list does.
  // Stryker disable next-line ArrayDeclaration
  return Array.isArray(value) ? value : [];
}

/** The offers that fit the workspace now, as one note, or null. */
export function currentPluginOfferNote(workspaceRoot: string): string | null {
  const files = trackedFiles(workspaceRoot);
  if (files === null) return null;
  const manifest = readJson(path.join(workspaceRoot, "package.json"));
  // Scalar manifests have no fields, so only null needs care.
  const kibi = (manifest as { kibi?: unknown } | null | undefined)?.kibi;
  const configured = configuredPlugins(kibi);
  if (configured === null) return null;
  const offers: NotedOffer[] = [...optionalPluginOffers(files, configured)];
  // Reading which sources are generated costs git and file reads: only for a
  // plugin that can still be offered.
  if (!configured.names.has(TREESITTER_PLUGIN)) {
    const treesitter = treesitterOffer(
      sourceFit(
        files,
        new Set(list(kibi, "declinedLanguagePacks").map(canonicalPluginName)),
        workspacePackRelevance(workspaceRoot, files, {
          generatedPaths: list(kibi, "generatedPaths"),
        }),
      ),
    );
    if (treesitter !== null) offers.unshift(treesitter);
  }
  return pluginOfferNote(offers);
}

/**
 * The plugin offer for a session's opening context, at most once per
 * workspace for each Kibi release, or null. Returning it records the release;
 * once recorded, nothing is listed. Advisory only: any failure, including no
 * Git or a Git directory that cannot be written, is silence.
 */
export function pluginOfferSessionNote(
  workspaceRoot: string,
  release?: string,
): string | null {
  try {
    if (!fs.existsSync(path.join(workspaceRoot, ".kb", "manifest.json")))
      return null;
    const directory = shownDirectory(workspaceRoot);
    const shown = path.join(
      directory,
      release ?? workspaceKibiRelease(workspaceRoot),
    );
    // rationale: without this check the exclusive write below still returns
    // null for a recorded release; it only saves listing the files again.
    // Stryker disable next-line ConditionalExpression
    if (fs.existsSync(shown)) return null;
    const note = currentPluginOfferNote(workspaceRoot);
    if (note === null) return null;
    fs.mkdirSync(directory, { recursive: true });
    // Exclusive: of two surfaces starting together, one shows it.
    fs.writeFileSync(shown, "", { flag: "wx" });
    return note;
  } catch {
    return null;
  }
}
