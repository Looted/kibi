import path from "node:path";
import {
  type ManifestSources,
  RELEASE_HISTORY_PATH,
  baselineCacheKey,
  resolveBaseline,
} from "./baseline.js";
import { loadCorpus } from "./corpus.js";
import { type RunScenarioDeps, mapLimit, runScenario } from "./harness.js";
import { judge } from "./judge.js";
import {
  type Changelog,
  collectChangelogDeclarations,
  collectDeclarations,
} from "./markers.js";
import { type SideDeps, candidateSide, installBaseline } from "./sides.js";
import type { Scenario } from "./types.js";

export type MainDeps = Readonly<{
  argv: readonly string[];
  repoRoot: string;
  cacheRoot: string;
  tmpRoot: string;
  sources: ManifestSources;
  sideDeps: SideDeps;
  scenarioDeps: RunScenarioDeps;
  /** File names in a directory, relative to it. */
  listDirectory(directory: string): string[];
  readFile(file: string): string;
  writeFile(file: string, text: string): void;
  importModule(file: string): Promise<{ default: Scenario }>;
  log(line: string): void;
}>;

type Options = Readonly<{
  list: boolean;
  cacheKey: boolean;
  only: readonly string[] | undefined;
  out: string | undefined;
  concurrency: number;
}>;

export function parseArguments(argv: readonly string[]): Options {
  let list = false;
  let cacheKey = false;
  let only: string[] | undefined;
  let out: string | undefined;
  let concurrency = 4;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = (): string => {
      index += 1;
      const next = argv[index];
      if (next === undefined) throw new Error(`${argument} needs a value`);
      return next;
    };
    if (argument === "--list") list = true;
    else if (argument === "--cache-key") cacheKey = true;
    else if (argument === "--only")
      only = value()
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
    else if (argument === "--out") out = value();
    else if (argument === "--concurrency") {
      concurrency = Number(value());
      if (!Number.isInteger(concurrency) || concurrency < 1) {
        throw new Error("--concurrency needs a positive integer");
      }
    } else throw new Error(`unknown argument ${argument}`);
  }
  return { list, cacheKey, only, out, concurrency };
}

function changesetFiles(deps: MainDeps): { file: string; text: string }[] {
  const directory = path.join(deps.repoRoot, ".changeset");
  return deps
    .listDirectory(directory)
    .filter(
      (name) => name.endsWith(".md") && name.toLowerCase() !== "readme.md",
    )
    .sort()
    .map((name) => ({
      file: `.changeset/${name}`,
      text: deps.readFile(path.join(directory, name)),
    }));
}

/** The CHANGELOG.md of every package, with the package's name. */
function changelogs(deps: MainDeps): Changelog[] {
  const root = path.join(deps.repoRoot, "packages");
  const found: Changelog[] = [];
  for (const directory of deps.listDirectory(root).sort()) {
    try {
      const name = (
        JSON.parse(
          deps.readFile(path.join(root, directory, "package.json")),
        ) as {
          name: string;
        }
      ).name;
      found.push({
        name,
        file: `packages/${directory}/CHANGELOG.md`,
        text: deps.readFile(path.join(root, directory, "CHANGELOG.md")),
      });
    } catch {
      // A directory without a package.json or a changelog declares nothing.
    }
  }
  return found;
}

/** Returns the process exit code. */
export async function runDifferential(deps: MainDeps): Promise<number> {
  const options = parseArguments(deps.argv);
  const corpusDirectory = path.join(
    deps.repoRoot,
    "test/hunt-corpus/scenarios",
  );
  const files = deps
    .listDirectory(corpusDirectory)
    .filter((name) => name.endsWith(".scenario.ts"))
    .map((name) => path.join(corpusDirectory, name));
  const corpus = await loadCorpus(files, deps.importModule);
  if (corpus.problems.length > 0) {
    for (const problem of corpus.problems) deps.log(`corpus: ${problem}`);
    return 1;
  }
  if (options.list) {
    for (const scenario of corpus.scenarios) {
      deps.log(
        `${scenario.id}\tfindings ${scenario.findings.join(",")}\t${scenario.summary}`,
      );
    }
    return 0;
  }
  const baseline = await resolveBaseline(
    deps.sources,
    path.join(deps.repoRoot, RELEASE_HISTORY_PATH),
  );
  if (options.cacheKey) {
    deps.log(baselineCacheKey(baseline));
    return 0;
  }

  const known = new Set(corpus.scenarios.map((scenario) => scenario.id));
  const unknownOnly = (options.only ?? []).filter((id) => !known.has(id));
  if (unknownOnly.length > 0) {
    deps.log(`--only names unknown scenarios: ${unknownOnly.join(", ")}`);
    return 1;
  }
  const selected = corpus.scenarios.filter(
    (scenario) =>
      options.only === undefined || options.only.includes(scenario.id),
  );

  const baselineSide = await installBaseline(
    baseline,
    deps.cacheRoot,
    deps.sideDeps,
  );
  const candidate = candidateSide(deps.repoRoot, deps.sideDeps);
  deps.log(`baseline:  ${baselineSide.label}`);
  deps.log(`candidate: ${candidate.label}`);

  const runs = selected.flatMap((scenario) =>
    scenario.candidateOnly === true
      ? [{ scenario, side: candidate }]
      : [
          { scenario, side: baselineSide },
          { scenario, side: candidate },
        ],
  );
  const results = await mapLimit(
    runs,
    options.concurrency,
    async ({ scenario, side }) => ({
      side: side.name,
      result: await runScenario(scenario, side, deps.scenarioDeps),
    }),
  );
  const byId = (name: "baseline" | "candidate"): Map<string, string> =>
    new Map(
      results
        .filter((entry) => entry.side === name)
        .map((entry) => [entry.result.id, entry.result.transcript]),
    );

  if (options.out !== undefined) {
    for (const entry of results) {
      deps.writeFile(
        path.join(options.out, entry.side, `${entry.result.id}.txt`),
        `${entry.result.transcript}\n`,
      );
    }
  }

  // A marker is read from the pending changesets and, once `changeset
  // version` has consumed them, from the changelog entries the published
  // release lacks.
  const pending = collectDeclarations(changesetFiles(deps));
  const released = collectChangelogDeclarations(changelogs(deps), baseline.all);
  const declarations = {
    declared: [...pending.declared, ...released.declared],
    problems: [...pending.problems, ...released.problems],
  };
  const selectedIds = new Set(selected.map((scenario) => scenario.id));
  const verdict = judge({
    scenarios: selected,
    baseline: byId("baseline"),
    candidate: byId("candidate"),
    declared: declarations.declared.filter(
      (entry) => selectedIds.has(entry.id) || !known.has(entry.id),
    ),
    markerProblems: declarations.problems,
    release: baseline.release,
  });
  for (const note of verdict.notes) deps.log(`note: ${note}`);
  for (const failure of verdict.failures) deps.log(`FAIL ${failure}`);
  deps.log(
    verdict.failures.length === 0
      ? `differential: ${selected.length} scenarios agree with release ${baseline.release} except where declared`
      : `differential: ${verdict.failures.length} problem(s)`,
  );
  return verdict.failures.length === 0 ? 0 : 1;
}
