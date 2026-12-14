import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  CORPUS_FORMAT,
  type CorpusFileContent,
  type CorpusGit,
  type CorpusScenario,
} from "../packages/cli/tests/helpers/upgrade-corpus";

export * from "../packages/cli/tests/helpers/upgrade-corpus";

/**
 * Capturing a tree and composing corpus files: the generator half of the
 * per-release corpus. Restoring is in the test helper next to the fixtures.
 */

/** Derived or per-machine files that are not part of what a person keeps. */
const SKIPPED = [
  /(^|\/)\.git\//,
  /(^|\/)node_modules\//,
  /^\.kb\/branches\/[^/]+\/(rdf|legacy)(\/|$)/,
  /^\.kb\/branches\/[^/]+\/(kb\.rdf|CURRENT|storage\.json|\.kibi-lock-owner\.json)$/,
  /^\.kb\/(usage\.log|briefs\/|proof\/runs\/|migrations\/)/,
  /^\.env\.kibi$/,
];

/** Every text file under `root`, keyed by its slash-separated relative path. */
export function captureTree(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory).sort()) {
      const absolute = path.join(directory, entry);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      const isDirectory = statSync(absolute).isDirectory();
      if (
        SKIPPED.some((pattern) => pattern.test(`${relative}/`)) &&
        isDirectory
      )
        continue;
      if (isDirectory) walk(absolute);
      else if (!SKIPPED.some((pattern) => pattern.test(relative))) {
        const bytes = readFileSync(absolute);
        const text = bytes.toString("utf8");
        if (!Buffer.from(text, "utf8").equals(bytes)) {
          throw new Error(`${relative} is not UTF-8 text`);
        }
        files[relative] = text;
      }
    }
  };
  walk(root);
  return files;
}

/** Split scenarios into the files they all share and what each adds. */
export function composeCorpusFile(
  meta: Readonly<{ cli: string; version: string }>,
  full: Readonly<
    Record<
      string,
      Readonly<{
        description: string;
        tree: Readonly<Record<string, string>>;
        git: CorpusGit;
        ownBlocking: readonly string[];
      }>
    >
  >,
): CorpusFileContent {
  const entries = Object.entries(full);
  const first = entries[0]?.[1].tree ?? {};
  const base: Record<string, string> = {};
  for (const [file, content] of Object.entries(first)) {
    if (entries.every(([, entry]) => entry.tree[file] === content)) {
      base[file] = content;
    }
  }
  const scenarios: Record<string, CorpusScenario> = {};
  for (const [name, entry] of entries) {
    const files: Record<string, string> = {};
    for (const [file, content] of Object.entries(entry.tree)) {
      if (base[file] !== content) files[file] = content;
    }
    const without = Object.keys(base).filter((file) => !(file in entry.tree));
    scenarios[name] = {
      description: entry.description,
      files,
      ...(without.length > 0 ? { without } : {}),
      git: entry.git,
      ownBlocking: entry.ownBlocking,
    };
  }
  return { format: CORPUS_FORMAT, ...meta, base, scenarios };
}
