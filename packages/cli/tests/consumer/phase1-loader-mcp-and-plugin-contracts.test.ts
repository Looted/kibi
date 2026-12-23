import { afterEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";
import { createTreeSitterSymbolExtractor } from "../../../plugin-treesitter/dist/extractor.js";
import { TS_RESOLVE_HOOKS } from "../../src/operations/proof/code-runner.js";
import { spawnSync } from "../helpers/isolated-env.js";
import {
  type ConsumerWorkspace,
  adviseProse,
  createConsumerWorkspace,
  doc,
  localeEnv,
  semanticFrontMatter,
  writeKbDocument,
} from "./workspace.js";

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const UNSET_LOCALE = localeEnv("unset");

/** The built runner, so that a real Node process can load it. */
const BUILT_CODE_RUNNER = path.resolve(
  import.meta.dir,
  "../../dist/operations/proof/code-runner.js",
);

/**
 * A real Node on PATH. `process.execPath` is Bun under `bun test`, and Bun can
 * put a `node` shim for itself on PATH, so each candidate is asked what it is.
 */
function realNode(): string {
  const probe =
    "process.exit(!process.versions.bun && process.allowedNodeEnvironmentFlags.has('--experimental-strip-types') ? 0 : 1)";
  for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
    if (directory === "") continue;
    const candidate = path.join(
      directory,
      process.platform === "win32" ? "node.exe" : "node",
    );
    if (spawnSync(candidate, ["-e", probe]).status === 0) return candidate;
  }
  throw new Error(
    "This test needs Node.js with --experimental-strip-types (22.6 or newer) on PATH.",
  );
}

function seedMinimalRequirement(
  ws: ConsumerWorkspace,
  reqId: string,
  statement: string,
): void {
  const { contract, propositions } = adviseProse(ws, statement);
  const entries = propositions.map((proposition) => ({
    ...proposition,
    status: "ontology_gap",
  }));
  writeKbDocument(
    ws,
    "requirements",
    reqId,
    doc(
      [
        `id: ${reqId}`,
        `title: ${JSON.stringify(statement)}`,
        "type: req",
        "status: open",
        "priority: should",
        "firmness: default",
        "proof_exempt: true",
        'proof_exempt_reason: "Consumer fixture requirement."',
        'approved_by: "consumer-test"',
        'approval_ref: "PR-phase1-slice2"',
        semanticFrontMatter(statement, contract, entries),
      ].join("\n"),
      `# ${statement}\n\n## Why\n\nExercises Phase 1 Slice 2 contracts.\n`,
    ),
  );
}

describe("Phase 1 Slice 2 consumer contracts", () => {
  test("evaluates a TypeScript module importing a directory barrel under Node strip-types", () => {
    workspace = createConsumerWorkspace("kibi-p1s2-node-barrel-");
    seedMinimalRequirement(
      workspace,
      "REQ-node-barrel",
      "The policy domain lists admin and viewer roles.",
    );
    workspace.write(
      "src/roles/index.ts",
      'export const BASE_ROLES: readonly string[] = ["admin"];\n',
    );
    workspace.write(
      "src/extra.ts",
      'export const EXTRA_ROLE: string = "viewer";\n',
    );
    // A file and a directory of the same name: the file wins without a slash,
    // the directory with one, as TypeScript resolves them.
    workspace.write("src/limits.ts", "export const LIMIT: number = 5;\n");
    workspace.write(
      "src/limits/index.ts",
      "export const LIMIT: number = 50;\n",
    );
    workspace.write(
      "src/limits/self.ts",
      [
        'import { LIMIT as dot } from ".";',
        'import { LIMIT as dotSlash } from "./";',
        "export const SELF: readonly number[] = [dot, dotSlash];",
      ].join("\n"),
    );
    workspace.write(
      "src/limits/nested/parent.ts",
      [
        'import { LIMIT as dots } from "..";',
        'import { LIMIT as dotsSlash } from "../";',
        "export const PARENT: readonly number[] = [dots, dotsSlash];",
      ].join("\n"),
    );
    workspace.write(
      "src/policy.ts",
      [
        'import { BASE_ROLES } from "./roles";',
        'import { BASE_ROLES as TRAILING_ROLES } from "./roles/";',
        'import { EXTRA_ROLE } from "./extra.js";',
        'import { LIMIT as FILE_LIMIT } from "./limits";',
        'import { LIMIT as DIRECTORY_LIMIT } from "./limits/";',
        'import { SELF } from "./limits/self";',
        'import { PARENT } from "./limits/nested/parent";',
        "export const LIMITS: readonly number[] = [",
        "  FILE_LIMIT,",
        "  DIRECTORY_LIMIT,",
        "  ...SELF,",
        "  ...PARENT,",
        "];",
        "export const ROLES: readonly string[] = [",
        "  ...BASE_ROLES,",
        "  ...(TRAILING_ROLES.length === 1 ? [EXTRA_ROLE] : []),",
        "];",
      ].join("\n"),
    );
    workspace.stage();
    workspace.sync();

    const evaluator = [
      "const [file] = process.argv.slice(-1);",
      'const { pathToFileURL } = await import("node:url");',
      'const { register } = await import("node:module");',
      `register("data:text/javascript," + encodeURIComponent(${JSON.stringify(TS_RESOLVE_HOOKS)}));`,
      "const mod = await import(pathToFileURL(file).href);",
      "console.log(JSON.stringify({ roles: mod.ROLES, limits: mod.LIMITS, bun: process.versions.bun ?? null }));",
    ].join("\n");

    // The runner's "node" choice is its own executable, so the runner itself
    // has to run under Node for the evaluator to run under Node.
    const driver = [
      `const { runCodeEvaluator } = await import(${JSON.stringify(pathToFileURL(BUILT_CODE_RUNNER).href)});`,
      "const [root, script] = process.argv.slice(-2);",
      'const file = root + "/src/policy.ts";',
      'const result = runCodeEvaluator(root, "src/policy.ts", { js: script }, [file], () => true, { runners: ["node"] });',
      "console.log(JSON.stringify(result));",
    ].join("\n");
    const run = spawnSync(
      realNode(),
      ["--input-type=module", "-e", driver, "--", workspace.root, evaluator],
      { cwd: workspace.root, encoding: "utf8", timeout: 60_000 },
    );
    expect(run.status).toBe(0);
    expect(JSON.parse(String(run.stdout).trim())).toEqual({
      ok: true,
      language: "js",
      value: {
        roles: ["admin", "viewer"],
        limits: [5, 50, 50, 50, 50, 50],
        bun: null,
      },
    });

    const status = workspace.json(["status", "--input", "-"], {}, UNSET_LOCALE);
    expect(status.status).toBe("success");
  });

  test("allows proof compact dry-run on detached HEAD while proof prune refuses detached writes", () => {
    workspace = createConsumerWorkspace("kibi-p1s2-detached-proof-");
    seedMinimalRequirement(
      workspace,
      "REQ-detached-proof",
      "Proof receipt dry-run compaction works on a detached checkout.",
    );
    workspace.stage();
    workspace.git("add", ".");
    workspace.git("commit", "-qm", "initial");
    workspace.write("NOTES.txt", "second commit\n");
    workspace.git("add", "NOTES.txt");
    workspace.git("commit", "-qm", "second");
    workspace.git("checkout", "-q", "HEAD~1");

    const dryRun = workspace.kibi(["proof", "compact", "--dry-run", "--json"], {
      env: UNSET_LOCALE,
    });
    expect(dryRun.status).toBe(0);
    const parsedDry = JSON.parse(dryRun.stdout) as {
      tests: unknown[];
      skipped: unknown[];
    };
    expect(Array.isArray(parsedDry.tests)).toBe(true);

    const pruneWrite = workspace.kibi(["proof", "prune", "--keep", "1"], {
      env: UNSET_LOCALE,
    });
    expect(pruneWrite.status).not.toBe(0);
    expect(`${pruneWrite.stdout}\n${pruneWrite.stderr}`).toMatch(
      /detached HEAD|checkout -b/i,
    );
  });

  test("auto-compiles an uncompiled branch store on first JSON query with pure JSON stdout", () => {
    workspace = createConsumerWorkspace("kibi-p1s2-autocompile-");
    seedMinimalRequirement(
      workspace,
      "REQ-autocompile-stdout",
      "First-use compilation keeps JSON stdout free of progress lines.",
    );
    workspace.stage();
    workspace.git("add", ".");
    workspace.git("commit", "-qm", "seed");
    rmSync(path.join(workspace.root, ".kb", "branches"), {
      recursive: true,
      force: true,
    });

    const run = workspace.kibi(["query", "--input", "-"], {
      input: { id: "REQ-autocompile-stdout" },
      env: UNSET_LOCALE,
    });
    expect(run.status).toBe(0);
    const envelope = JSON.parse(run.stdout) as {
      status: string;
      data: { count: number };
    };
    expect(envelope.status).toBe("success");
    expect(envelope.data.count).toBe(1);
    expect(run.stderr).toContain("Compiling the KB store");
  });

  test("refuses oversized Tree-sitter input with TREESITTER_INPUT_LIMIT while CLI check stays clean", async () => {
    workspace = createConsumerWorkspace("kibi-p1s2-treesitter-limit-");
    seedMinimalRequirement(
      workspace,
      "REQ-treesitter-limit",
      "Oversized source analysis inputs report TREESITTER_INPUT_LIMIT without uncovered ranges.",
    );
    workspace.stage();
    workspace.sync();

    const extractor = createTreeSitterSymbolExtractor();
    const oversized = "x".repeat(1_048_577);
    const analysis = await extractor.analyze({
      path: "src/oversized.py",
      content: oversized,
    });
    expect(analysis.status).toBe("failed");
    expect(analysis.diagnostics[0]?.code).toBe("TREESITTER_INPUT_LIMIT");
    expect(analysis.uncoveredRanges).toEqual([]);
    expect(
      validateSourceAnalysisResultV2(analysis, {
        path: "src/oversized.py",
        content: oversized,
      }),
    ).toEqual(analysis);

    const check = workspace.json(["check", "--input", "-"], {}, UNSET_LOCALE);
    expect(check.status).toBe("success");
  });
});
