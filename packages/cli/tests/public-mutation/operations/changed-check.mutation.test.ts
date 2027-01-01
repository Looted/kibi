import { describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  GitRequired,
  InputError,
  OperationError,
} from "../../../src/cli-errors.js";
import {
  type ChangedCheckContent,
  type ChangedGateRun,
  changedCheckContent,
  changedCheckSummary,
  createChangedGateRunner,
  executeChangedCheck,
  fitChangedCheckToBudget,
  runChangedGate,
} from "../../../src/public/operations/changed-check.js";
import {
  RESULT_BUDGET_CHARS,
  RESULT_CEILING_CHARS,
  RESULT_TRUNCATED,
  fitOperationResult,
} from "../../../src/public/operations/result-budget.js";

const gateJson = (structuredContent: Record<string, unknown>) =>
  `${JSON.stringify({ structuredContent })}\n`;

const REFUSED: ChangedGateRun = {
  exitCode: 1,
  stdout: `noise before the result\n${gateJson({
    violations: [{ rule: "symbol-traceability", entityId: "SYM-a" }],
    count: 1,
    diagnostics: [
      { category: "x", severity: "error" },
      { category: "y", severity: "warning" },
    ],
    qualityDiagnostics: [
      { id: "symbols_manifest_stale", severity: "error", blocking: true },
      { id: "symbol_semantic_review_needed", severity: "warning" },
    ],
    staged: { files: 1 },
    messages: ["Staged files: 1 total", 2],
    ownerFindings: [{ symbol: "a" }],
    operationalError: "boom",
  })}`,
};

describe("changedCheckContent", () => {
  test("tags every gate finding with what it stops", () => {
    expect(changedCheckContent(REFUSED)).toStrictEqual({
      changed: true,
      commitAllowed: false,
      violations: [
        { rule: "symbol-traceability", entityId: "SYM-a", blocks: "commit" },
      ],
      count: 1,
      diagnostics: [
        { category: "x", severity: "error", blocks: "commit" },
        { category: "y", severity: "warning", blocks: "none" },
      ],
      qualityDiagnostics: [
        {
          id: "symbols_manifest_stale",
          severity: "error",
          blocking: true,
          blocks: "commit",
        },
        {
          id: "symbol_semantic_review_needed",
          severity: "warning",
          blocks: "none",
        },
      ],
      messages: ["Staged files: 1 total", "2"],
      staged: { files: 1 },
      ownerFindings: [{ symbol: "a" }],
      operationalError: "boom",
    });
  });

  test("lists the record-the-reason step of each firm_reason_missing warning, not required", () => {
    const input = { type: "req", id: "REQ-a", why: "<reason>" };
    const content = changedCheckContent({
      exitCode: 0,
      stdout: gateJson({
        qualityDiagnostics: [
          {
            id: "firm_reason_missing",
            severity: "warning",
            blocking: false,
            message: "No reason is recorded for REQ-a.",
            evidence: { reasonInput: input },
          },
          { id: "firm_reason_missing", severity: "warning", blocking: false },
          { id: "other", severity: "warning", evidence: { reasonInput: 1 } },
        ],
      }),
    });
    expect(content.commitAllowed).toBe(true);
    expect(content.nextActions).toEqual([
      {
        operation: "kb_upsert",
        input,
        reason: "No reason is recorded for REQ-a.",
        required: false,
      },
    ]);
    expect(
      changedCheckContent({ exitCode: 0, stdout: "{}" }).nextActions,
    ).toBeUndefined();
  });

  test("passes on the warnings that never block the commit", () => {
    const content = changedCheckContent({
      exitCode: 0,
      stdout: gateJson({
        advisories: [
          { id: "test_weakened", severity: "warning", blocking: false },
        ],
      }),
    });
    expect(content.commitAllowed).toBe(true);
    expect(content.advisories).toStrictEqual([
      {
        id: "test_weakened",
        severity: "warning",
        blocking: false,
        blocks: "none",
      },
    ]);
  });

  test("tags an advisory that blocks with what it stops", () => {
    const content = changedCheckContent({
      exitCode: 1,
      stdout: gateJson({
        advisories: [{ id: "a", severity: "error" }, { id: "b" }],
      }),
    });
    expect(content.advisories).toStrictEqual([
      { id: "a", severity: "error", blocks: "commit" },
      { id: "b", blocks: "none" },
    ]);
  });

  test("carries the firm-edit review plan only when the gate prints one", () => {
    const plan = [{ operation: "kb_review_firm_edit", input: { id: "REQ-a" } }];
    expect(
      changedCheckContent({
        exitCode: 1,
        stdout: gateJson({ firmEditReviewPlan: plan }),
      }).firmEditReviewPlan,
    ).toStrictEqual(plan);
    expect(
      "firmEditReviewPlan" in
        changedCheckContent({ exitCode: 1, stdout: gateJson({}) }),
    ).toBe(false);
  });

  test("a passing gate with nothing to say allows the commit", () => {
    expect(
      changedCheckContent({ exitCode: 0, stdout: gateJson({ messages: "x" }) }),
    ).toStrictEqual({
      changed: true,
      commitAllowed: true,
      violations: [],
      count: 0,
      diagnostics: [],
      qualityDiagnostics: [],
      messages: [],
    });
    expect(
      changedCheckContent({ exitCode: 0, stdout: "{}" }).commitAllowed,
    ).toBe(true);
  });

  test("a refusal reported only on stderr is listed in the messages", () => {
    const generated = changedCheckContent({
      exitCode: 1,
      stdout: gateJson({ messages: ["Staged files: 1 total"] }),
      stderr:
        "kibi: generated manifest drift in staged snapshot: .kb/symbols.yaml\n  Run kibi sync.  \n\nStaged files: 1 total\n",
    });
    expect(generated.commitAllowed).toBe(false);
    expect(generated.messages).toStrictEqual([
      "Staged files: 1 total",
      "kibi: generated manifest drift in staged snapshot: .kb/symbols.yaml",
      "Run kibi sync.",
    ]);
    expect(changedCheckSummary(generated)).toBe(
      "✗ A commit of these changes is refused:\nStaged files: 1 total\nkibi: generated manifest drift in staged snapshot: .kb/symbols.yaml\nRun kibi sync.",
    );
    // The operational error is not repeated; a passing run's stderr and a
    // run without stderr add nothing.
    expect(
      changedCheckContent({ ...REFUSED, stderr: "boom\n" }).messages,
    ).toStrictEqual(["Staged files: 1 total", "2"]);
    expect(
      changedCheckContent({
        exitCode: 0,
        stdout: gateJson({}),
        stderr: "noise",
      }).messages,
    ).toStrictEqual([]);
  });

  test("an output that is not JSON throws", () => {
    expect(() =>
      changedCheckContent({ exitCode: 1, stdout: "not json" }),
    ).toThrow();
  });
});

describe("changedCheckSummary", () => {
  test("names the verdict and how many findings block the commit", () => {
    expect(changedCheckSummary(changedCheckContent(REFUSED))).toBe(
      "✗ A commit of these changes is refused: 3 findings block the commit.\nStaged files: 1 total\n2\nboom",
    );
    const one = changedCheckContent({
      exitCode: 1,
      stdout: gateJson({ violations: [{ rule: "r" }] }),
    });
    expect(changedCheckSummary(one)).toBe(
      "✗ A commit of these changes is refused: 1 finding blocks the commit.",
    );
    expect(
      changedCheckSummary(
        changedCheckContent({
          exitCode: 0,
          stdout: gateJson({ messages: ["✓ No violations found."] }),
        }),
      ),
    ).toBe(
      "✓ A commit of these changes passes the commit gate.\n✓ No violations found.",
    );
  });
});

describe("executeChangedCheck", () => {
  test("hands the root and files to the runner and returns its tagged verdict", async () => {
    const calls: unknown[] = [];
    const result = await executeChangedCheck(
      "/repo",
      ["a.ts"],
      async (...a) => {
        calls.push(a);
        return REFUSED;
      },
    );
    expect(calls).toStrictEqual([["/repo", ["a.ts"], undefined]]);
    expect(result.structuredContent).toStrictEqual(
      changedCheckContent(REFUSED),
    );
    expect(result.content).toStrictEqual([
      {
        type: "text",
        text: changedCheckSummary(changedCheckContent(REFUSED)),
      },
    ]);
  });
});

describe("executeChangedCheck with a base", () => {
  test("hands the base to the runner", async () => {
    const calls: unknown[] = [];
    await executeChangedCheck(
      "/repo",
      undefined,
      async (...a) => {
        calls.push(a);
        return REFUSED;
      },
      0,
      "origin/develop",
    );
    expect(calls).toStrictEqual([["/repo", undefined, "origin/develop"]]);
  });

  test("refuses to limit a range to files, by code, without running the gate", async () => {
    let ran = 0;
    const runner = async () => {
      ran += 1;
      return REFUSED;
    };
    const error = await executeChangedCheck(
      "/repo",
      ["a.ts"],
      runner,
      0,
      "main",
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(InputError);
    expect(error).toMatchObject({
      code: "VALIDATION_FAILED",
      detail:
        "base judges the whole commit range; it cannot be limited to sourceFiles.",
      retryable: false,
    });
    expect(ran).toBe(0);
    // No files named is the whole range.
    await executeChangedCheck("/repo", [], runner, 0, "main");
    expect(ran).toBe(1);
  });
});

describe("runChangedGate", () => {
  test("rejects with the CLI's error when it prints no result", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-changed-gate-"));
    try {
      // Not a git repository, so the changed check refuses it.
      writeFileSync(path.join(root, "a.ts"), "export const a = 1;\n");
      const refusal = await runChangedGate(root, ["a.ts"]).catch(
        (error: unknown) => error,
      );
      expect(refusal).toBeInstanceOf(GitRequired);
      expect(refusal).toMatchObject({
        code: "GIT_REQUIRED",
        retryable: false,
      });
      expect((refusal as Error).message).toMatch(/needs a Git repository/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);
});

describe("createChangedGateRunner", () => {
  // A stand-in CLI: waits for stdin to end (so a child given a stdin pipe
  // never finishes), then does what its first argument says.
  const FAKE = `
const [mode, ...args] = process.argv.slice(2);
process.stdin.on("data", () => {});
process.stdin.on("end", () => {
  if (mode === "embedded") {
    process.stderr.write("fatal: Error [GIT_REQUIRED]: only a refusal at a line start\\n");
    process.exit(1);
  }
  if (mode === "git" || mode === "path" || mode === "nogit" || mode === "unreadable") {
    process.stderr.write(mode === "git" ? "Error [GIT_REQUIRED]: needs Git\\nrun kibi check\\n" : mode === "unreadable" ? "Error [GIT_REPOSITORY_UNREADABLE]: Git refuses .git. Make the repository readable for this user, then retry.\\n" : mode === "nogit" ? "Error [GIT_NOT_AVAILABLE]: Git cannot run. Install Git (or put it on PATH), then retry.\\n" : "warning\\nError [VALIDATION_FAILED]: nope.ts is not tracked\\n");
    process.exit(1);
  }
  process.stderr.write(mode === "long" ? "x".repeat(3000) : "  boom  ");
  if (mode === "silent" || mode === "long") process.exit(3);
  if (mode === "blank") { process.stdout.write("  \\n"); process.exit(0); }
  if (mode === "env") { process.stdout.write(JSON.stringify({ telemetry: process.env.KIBI_TELEMETRY }) + "\\n"); process.exit(0); }
  process.stdout.write("noise\\n" + JSON.stringify({ args, cwd: process.cwd() }) + "\\n");
  if (mode === "killed") process.kill(process.pid, "SIGKILL");
  process.exit(1);
});
process.stdin.resume();
`;
  let dir: string;
  const runner = (mode: string) =>
    createChangedGateRunner(process.execPath, [
      path.join(dir, "fake.mjs"),
      mode,
    ]);

  test("passes the check arguments and the workspace root, and reads its output", async () => {
    dir = mkdtempSync(path.join(tmpdir(), "kibi-changed-runner-"));
    try {
      writeFileSync(path.join(dir, "fake.mjs"), FAKE);
      const named = await runner("print")(dir, ["a.ts", "b.ts"]);
      expect(named.exitCode).toBe(1);
      const [noise, json] = named.stdout.trim().split("\n");
      expect(noise).toBe("noise");
      expect(JSON.parse(json as string)).toStrictEqual({
        args: ["check", "--changed", "a.ts", "b.ts", "--format", "json"],
        cwd: realpathSync(dir),
      });
      // A name starting with "-" stays a path, not an option of kibi check.
      const dashed = await runner("print")(dir, ["--rules", "-x.ts"]);
      expect(
        JSON.parse(dashed.stdout.trim().split("\n")[1] as string).args,
      ).toStrictEqual([
        "check",
        "--changed",
        "./--rules",
        "./-x.ts",
        "--format",
        "json",
      ]);
      const ranged = await runner("print")(dir, undefined, "origin/develop");
      expect(
        JSON.parse(ranged.stdout.trim().split("\n")[1] as string).args,
      ).toStrictEqual([
        "check",
        "--changed",
        "--base",
        "origin/develop",
        "--format",
        "json",
      ]);
      const all = await runner("print")(dir, undefined);
      expect(
        JSON.parse(all.stdout.trim().split("\n")[1] as string).args,
      ).toStrictEqual(["check", "--changed", "--format", "json"]);
      expect((await runner("killed")(dir, undefined)).exitCode).toBe(1);
      // The caller records the operation once: the gate it starts is silent.
      const previous = process.env.KIBI_TELEMETRY;
      process.env.KIBI_TELEMETRY = "1";
      try {
        const env = await runner("env")(dir, undefined);
        expect(JSON.parse(env.stdout.trim())).toStrictEqual({ telemetry: "0" });
        expect(process.env.KIBI_TELEMETRY).toBe("1");
      } finally {
        if (previous === undefined)
          Reflect.deleteProperty(process.env, "KIBI_TELEMETRY");
        else process.env.KIBI_TELEMETRY = previous;
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("rejects with the refusal code, not retryable, when the child refuses", async () => {
    dir = mkdtempSync(path.join(tmpdir(), "kibi-changed-runner-"));
    try {
      writeFileSync(path.join(dir, "fake.mjs"), FAKE);
      const git = await runner("git")(dir, undefined).catch((e: unknown) => e);
      expect(git).toBeInstanceOf(GitRequired);
      expect(git).toMatchObject({
        code: "GIT_REQUIRED",
        detail: "needs Git\nrun kibi check",
        retryable: false,
      });
      const missing = await runner("nogit")(dir, undefined).catch(
        (e: unknown) => e,
      );
      expect(missing).toBeInstanceOf(OperationError);
      expect(missing).toMatchObject({
        code: "GIT_NOT_AVAILABLE",
        detail: "Git cannot run. Install Git (or put it on PATH), then retry.",
        retryable: false,
      });
      const unreadable = await runner("unreadable")(dir, undefined).catch(
        (e: unknown) => e,
      );
      expect(unreadable).toBeInstanceOf(OperationError);
      expect(unreadable).toMatchObject({
        code: "GIT_REPOSITORY_UNREADABLE",
        detail:
          "Git refuses .git. Make the repository readable for this user, then retry.",
        retryable: false,
      });
      const bad = await runner("path")(dir, ["nope.ts"]).catch(
        (e: unknown) => e,
      );
      expect(bad).toBeInstanceOf(InputError);
      expect(bad).toMatchObject({
        code: "VALIDATION_FAILED",
        detail: "nope.ts is not tracked",
        retryable: false,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("a refusal wording that does not start a line is not a refusal", async () => {
    dir = mkdtempSync(path.join(tmpdir(), "kibi-changed-runner-"));
    try {
      writeFileSync(path.join(dir, "fake.mjs"), FAKE);
      const error = await runner("embedded")(dir, undefined).catch(
        (e: unknown) => e,
      );
      expect(error).not.toBeInstanceOf(GitRequired);
      expect((error as Error).message).toBe(
        "kibi check --changed printed no result (exit 1): fatal: Error [GIT_REQUIRED]: only a refusal at a line start",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("rejects with the exit code and trimmed stderr when nothing is printed", async () => {
    dir = mkdtempSync(path.join(tmpdir(), "kibi-changed-runner-"));
    try {
      writeFileSync(path.join(dir, "fake.mjs"), FAKE);
      await expect(runner("silent")(dir, undefined)).rejects.toThrow(
        /^kibi check --changed printed no result \(exit 3\): boom$/,
      );
      await expect(runner("blank")(dir, undefined)).rejects.toThrow(
        /^kibi check --changed printed no result \(exit 0\): boom$/,
      );
      const long = await runner("long")(dir, undefined).catch(
        (error: Error) => error.message,
      );
      expect(long).toBe(
        `kibi check --changed printed no result (exit 3): ${"x".repeat(2000)}`,
      );
      await expect(
        createChangedGateRunner(path.join(dir, "missing-binary"), [])(
          dir,
          undefined,
        ),
      ).rejects.toThrow(/ENOENT/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("runChangedGate finds the kibi CLI", () => {
  // A stand-in kibi: prints which file ran and the arguments it was given.
  const STAND_IN = `process.stdout.write(JSON.stringify({ bin: process.argv[1], args: process.argv.slice(2) }) + "\\n");\n`;
  let dir: string;
  const setup = () => {
    dir = realpathSync(mkdtempSync(path.join(tmpdir(), "kibi-changed-cli-")));
    for (const bin of [
      "sibling/bin/kibi",
      "installed/bin/kibi",
      "ws/node_modules/kibi-cli/bin/kibi",
    ]) {
      mkdirSync(path.dirname(path.join(dir, bin)), { recursive: true });
      writeFileSync(path.join(dir, bin), STAND_IN);
    }
    mkdirSync(path.join(dir, "ws"), { recursive: true });
  };
  const probe = (
    existing: readonly string[],
    resolve: (specifier: string) => string = () => {
      throw new Error("not installed");
    },
  ) => ({
    // ../../../bin/kibi from here is <dir>/sibling/bin/kibi.
    moduleUrl: pathToFileURL(path.join(dir, "sibling/a/b/c/changed-check.js"))
      .href,
    exists: (file: string) =>
      existing.some((name) => path.join(dir, name) === file),
    resolve,
    nodePath: process.execPath,
  });
  const ran = async (
    existing: readonly string[],
    resolve?: (specifier: string) => string,
  ) => {
    const run = await runChangedGate(
      path.join(dir, "ws"),
      ["a.ts"],
      undefined,
      probe(existing, resolve),
    );
    return JSON.parse(run.stdout) as { bin: string; args: string[] };
  };
  const all = [
    "sibling/bin/kibi",
    "installed/bin/kibi",
    "ws/node_modules/kibi-cli/bin/kibi",
  ];

  test("starts the CLI beside this module first, through node", async () => {
    setup();
    try {
      expect(
        await ran(all, () => path.join(dir, "installed/bin/kibi")),
      ).toStrictEqual({
        bin: path.join(dir, "sibling/bin/kibi"),
        args: ["check", "--changed", "a.ts", "--format", "json"],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("bundled elsewhere, starts the installed @getkibi/cli bin it resolves", async () => {
    setup();
    try {
      const asked: string[] = [];
      const run = await ran(all.slice(1), (specifier) => {
        asked.push(specifier);
        return path.join(dir, "installed/bin/kibi");
      });
      expect(run.bin).toBe(path.join(dir, "installed/bin/kibi"));
      expect(asked).toStrictEqual(["@getkibi/cli/bin/kibi"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("without @getkibi/cli beside it, starts the bin the forwarding kibi-cli package exports", async () => {
    setup();
    try {
      const asked: string[] = [];
      const run = await ran(all.slice(1), (specifier) => {
        asked.push(specifier);
        if (specifier.startsWith("@getkibi/")) throw new Error("not found");
        return path.join(dir, "installed/bin/kibi");
      });
      expect(run.bin).toBe(path.join(dir, "installed/bin/kibi"));
      expect(asked).toStrictEqual([
        "@getkibi/cli/bin/kibi",
        "kibi-cli/bin/kibi",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("a resolved bin missing on disk, or no kibi-cli package, falls to the workspace's", async () => {
    setup();
    try {
      const local = path.join(dir, "ws/node_modules/kibi-cli/bin/kibi");
      expect(
        (await ran(all.slice(2), () => path.join(dir, "installed/bin/kibi")))
          .bin,
      ).toBe(local);
      expect((await ran(all.slice(2))).bin).toBe(local);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("the workspace's own @getkibi/cli is tried before its kibi-cli", async () => {
    setup();
    try {
      const own = "ws/node_modules/@getkibi/cli/bin/kibi";
      mkdirSync(path.dirname(path.join(dir, own)), { recursive: true });
      writeFileSync(path.join(dir, own), STAND_IN);
      expect((await ran([own])).bin).toBe(path.join(dir, own));
      expect((await ran([own, ...all.slice(2)])).bin).toBe(path.join(dir, own));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("with none of them, starts kibi from PATH", async () => {
    setup();
    const previous = process.env.PATH;
    try {
      const onPath = path.join(dir, "path");
      mkdirSync(onPath);
      writeFileSync(
        path.join(onPath, "kibi"),
        `#!/bin/sh\necho "{\\"bin\\":\\"path\\",\\"args\\":[\\"$*\\"]}"\n`,
        { mode: 0o755 },
      );
      process.env.PATH = onPath;
      expect(await ran([])).toStrictEqual({
        bin: "path",
        args: ["check --changed a.ts --format json"],
      });
    } finally {
      process.env.PATH = previous;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test("by default, resolves the installed kibi-cli bin from this module", async () => {
    setup();
    try {
      // No CLI beside the module: the default resolve finds kibi-cli's own
      // bin, which refuses a workspace that is not a git repository.
      await expect(
        runChangedGate(path.join(dir, "ws"), ["a.ts"], undefined, {
          moduleUrl: pathToFileURL(path.join(dir, "none/a/b/c/x.js")).href,
        }),
      ).rejects.toThrow(/^kibi check --changed needs a Git repository/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});

/** A commit gate result for a working tree with `n` findings per list. */
function bigGate(n: number, extra: Record<string, unknown> = {}) {
  const pad = (c: string, k: number) => c.repeat(k);
  return {
    violations: Array.from({ length: n }, (_, i) => ({
      rule: i % 3 === 0 ? "symbol-coverage" : "symbol-traceability",
      entityId: `SYM-${i}`,
      description: pad("d", 150),
      suggestion: pad("s", 200),
      source: `src/f${i}.ts`,
    })),
    count: n,
    diagnostics: Array.from({ length: n }, (_, i) => ({
      id: "staged_file_ownership_missing",
      severity: i % 2 === 0 ? "warning" : "error",
      blocking: i % 2 !== 0,
      path: `src/f${i}.ts`,
      message: pad("m", 120),
    })),
    qualityDiagnostics: Array.from({ length: n }, (_, i) => ({
      id: "symbols_manifest_stale",
      severity: "error",
      blocking: i % 2 === 0,
      message: pad("q", 100),
    })),
    staged: {
      version: "v1",
      files: Array.from({ length: n }, (_, i) => ({
        path: `src/f${i}.ts`,
        requirementIds: [],
      })),
      diagnostics: [{ repeated: true }],
    },
    ownerFindings: Array.from({ length: n }, (_, i) => ({
      symbol: `s${i}`,
      payloads: [{ pad: pad("p", 300) }],
    })),
    messages: ["Staged files"],
    ...extra,
  };
}

const bigRun = (n: number, extra: Record<string, unknown> = {}) => ({
  exitCode: 1,
  stdout: gateJson(bigGate(n, extra)),
});

const kbCheck = { name: "kb_check", effects: ["kb-read"] as const };

describe("a changed check on a working tree with many findings", () => {
  test("is fitted to the budget instead of refused over the ceiling", async () => {
    const result = await executeChangedCheck("/repo", undefined, async () =>
      bigRun(600),
    );
    const raw = JSON.stringify(changedCheckContent(bigRun(600))).length;
    // What the gate returned is far over what a tool result may carry.
    expect(raw).toBeGreaterThan(RESULT_CEILING_CHARS);
    const fitted = fitOperationResult(kbCheck, { changed: true }, result);
    const data = fitted.result.structuredContent as ChangedCheckContent;
    expect(JSON.stringify(data).length).toBeLessThanOrEqual(
      RESULT_BUDGET_CHARS,
    );
    expect(data.count).toBe(600);
    expect(data.commitAllowed).toBe(false);
    expect(fitted.diagnostics.map((d) => d.code)).toStrictEqual([
      RESULT_TRUNCATED,
    ]);
    const next = data.truncation?.nextOffset as number;
    expect(next).toBe(data.violations.length);
    expect(fitted.nextActions).toStrictEqual([
      {
        operation: "kb_check",
        input: { changed: true, offset: next },
        reason: `Read the rows after the first ${next}.`,
        required: false,
      },
    ]);
    // The text still states the whole verdict, then how the cut was made.
    expect(result.content[0]?.text).toContain(
      changedCheckSummary(changedCheckContent(bigRun(600))),
    );
    expect(result.content[0]?.text).toContain("1500 findings block the commit");
    expect(result.content[0]?.text).toContain(data.truncation?.hint);
  });

  test("lists blocking findings before advice and counts what it leaves out", () => {
    // The quality diagnostics that block come last in the gate's output.
    const content = changedCheckContent(
      bigRun(600, {
        qualityDiagnostics: Array.from({ length: 600 }, (_, i) => ({
          id: "symbols_manifest_stale",
          severity: "error",
          blocking: i >= 590,
          message: "q".repeat(100),
        })),
      }),
    );
    const fitted = fitChangedCheckToBudget(content);
    const truncation = fitted.truncation;
    expect(fitted.truncated).toBe(true);
    expect(truncation?.total).toBe(600);
    expect(truncation?.returned).toBe(fitted.violations.length);
    expect(truncation?.omitted).toBe(600 - fitted.violations.length);
    // Violations past the page are counted by rule.
    expect(
      Object.values(truncation?.omittedByRule ?? {}).reduce((a, b) => a + b, 0),
    ).toBe(600 - fitted.violations.length);
    expect(Object.keys(truncation?.omittedByRule ?? {}).sort()).toStrictEqual([
      "symbol-coverage",
      "symbol-traceability",
    ]);
    // Every list that was cut says by how much.
    expect(Object.keys(truncation?.lists ?? {}).sort()).toStrictEqual([
      "diagnostics",
      "ownerFindings",
      "qualityDiagnostics",
      "stagedFiles",
    ]);
    // Blocking entries come before the advice in a cut list.
    const blocks = fitted.qualityDiagnostics.map((d) => d.blocks);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.length).toBeLessThan(600);
    expect(blocks).toStrictEqual(Array(blocks.length).fill("commit"));
    const staged = fitted.staged as Record<string, unknown>;
    expect(staged.diagnostics).toBeUndefined();
    expect(staged.version).toBe("v1");
    expect(staged.filesOmitted).toBe(600 - (staged.files as unknown[]).length);
  });

  test("pages through every violation with offset", () => {
    const content = changedCheckContent(bigRun(300));
    const seen: string[] = [];
    let offset = 0;
    for (let pages = 0; pages < 100; pages += 1) {
      const page = fitChangedCheckToBudget(content, offset);
      expect(JSON.stringify(page).length).toBeLessThanOrEqual(
        RESULT_BUDGET_CHARS,
      );
      seen.push(...page.violations.map((v) => String(v.entityId)));
      const next = page.truncation?.nextOffset;
      if (next === undefined) {
        expect(page.truncation?.hint).toContain("Narrow with sourceFiles");
        expect(page.truncation?.omittedByRule).toBeUndefined();
        break;
      }
      expect(next).toBe(offset + page.violations.length);
      offset = next;
    }
    expect(seen).toStrictEqual(
      content.violations.map((v) => String(v.entityId)),
    );
  });

  test("an offset past the last violation lists none and ends the paging", () => {
    const content = changedCheckContent(bigRun(5));
    const page = fitChangedCheckToBudget(content, 99);
    expect(page.violations).toStrictEqual([]);
    expect(page.truncation?.nextOffset).toBeUndefined();
    expect(page.truncation?.omitted).toBe(0);
    expect(page.count).toBe(5);
  });

  test("staged violations that name no rule are counted together", () => {
    const gate = bigGate(400);
    gate.violations = gate.violations.map(
      ({ rule: _rule, ...staged }) => staged,
    ) as never;
    const page = fitChangedCheckToBudget(
      changedCheckContent({ exitCode: 1, stdout: gateJson(gate) }),
    );
    expect(page.truncation?.omittedByRule).toStrictEqual({
      "(no rule)": 400 - page.violations.length,
    });
  });

  test("a blocking diagnostic larger than its share is cut, advice that large is left out", () => {
    const files = Array.from({ length: 3000 }, (_, i) => `src/f${i}.ts`);
    const gate = {
      violations: [{ rule: "r", entityId: "SYM-a" }],
      qualityDiagnostics: [
        {
          id: "symbols_manifest_stale",
          severity: "error",
          blocking: true,
          files,
        },
        { id: "symbol_semantic_review_needed", severity: "warning", files },
      ],
      diagnostics: [{ id: "advice", severity: "warning", files }],
    };
    const page = fitChangedCheckToBudget(
      changedCheckContent({ exitCode: 1, stdout: gateJson(gate) }),
    );
    expect(page.qualityDiagnostics).toHaveLength(1);
    expect(page.qualityDiagnostics[0]).toMatchObject({
      id: "symbols_manifest_stale",
      blocks: "commit",
      omittedFields: ["files"],
    });
    expect(page.diagnostics).toStrictEqual([]);
    expect(page.truncation?.lists).toStrictEqual({
      qualityDiagnostics: { returned: 1, total: 2 },
      diagnostics: { returned: 0, total: 1 },
    });
    // An owner finding is cut the same way, since it refuses the commit.
    const owned = fitChangedCheckToBudget(
      changedCheckContent({
        exitCode: 1,
        stdout: gateJson({
          ...gate,
          qualityDiagnostics: [],
          ownerFindings: [
            { blocks: "commit", symbol: "a", payloads: [{ files }] },
          ],
        }),
      }),
    );
    expect(owned.ownerFindings).toHaveLength(1);
    expect(owned.ownerFindings).toMatchObject([
      { blocks: "commit", symbol: "a", omittedFields: ["payloads.0.files"] },
    ]);
    expect(JSON.stringify(page).length).toBeLessThanOrEqual(
      RESULT_BUDGET_CHARS,
    );
  });

  test("a result within the budget is returned as it is", () => {
    const content = changedCheckContent(bigRun(2));
    expect(fitChangedCheckToBudget(content)).toBe(content);
    const passing = changedCheckContent({
      exitCode: 0,
      stdout: gateJson({ messages: ["ok"] }),
    });
    expect(fitChangedCheckToBudget(passing)).toBe(passing);
  });

  test("a violation larger than its share is cut so the page still moves on", () => {
    const huge = bigGate(3);
    huge.violations[0] = {
      ...huge.violations[0],
      evidence: { items: Array.from({ length: 4000 }, (_, i) => `e${i}`) },
    } as never;
    const page = fitChangedCheckToBudget(
      changedCheckContent({ exitCode: 1, stdout: gateJson(huge) }),
    );
    expect(page.violations).toHaveLength(1);
    expect(page.violations[0]?.entityId).toBe("SYM-0");
    expect(
      (page.violations[0] as { omittedFields?: string[] }).omittedFields,
    ).toStrictEqual(["evidence.items"]);
    expect(page.truncation?.nextOffset).toBe(1);
    expect(JSON.stringify(page).length).toBeLessThanOrEqual(
      RESULT_BUDGET_CHARS,
    );
  });

  test("keeps the scalars, a few messages and a short operational error", () => {
    const run = {
      exitCode: 1,
      stdout: gateJson({
        ...bigGate(400),
        messages: Array.from(
          { length: 30 },
          (_, i) => `${i}${"m".repeat(900)}`,
        ),
        operationalError: "e".repeat(10_000),
      }),
    };
    const page = fitChangedCheckToBudget(changedCheckContent(run));
    expect(page.changed).toBe(true);
    expect(page.commitAllowed).toBe(false);
    expect(page.messages).toHaveLength(10);
    expect(page.messages[0]).toBe(`0${"m".repeat(399)}…`);
    expect(page.operationalError).toBe("e".repeat(2000));
    expect(page.truncation?.lists?.messages).toStrictEqual({
      returned: 10,
      total: 30,
    });
    expect(JSON.stringify(page).length).toBeLessThanOrEqual(
      RESULT_BUDGET_CHARS,
    );
  });

  test("copes with a gate that has no staged records, owner findings or violations", () => {
    const only = bigGate(500);
    const content = changedCheckContent({
      exitCode: 0,
      stdout: gateJson({
        diagnostics: only.diagnostics,
        staged: { note: "no file list", files: "none" },
      }),
    });
    const page = fitChangedCheckToBudget(content);
    expect(page.violations).toStrictEqual([]);
    expect(page.ownerFindings).toBeUndefined();
    expect(page.staged).toStrictEqual({ note: "no file list" });
    expect(page.truncation?.nextOffset).toBeUndefined();
    expect(page.truncation?.lists).toStrictEqual({
      diagnostics: { returned: page.diagnostics.length, total: 500 },
    });
    const bare = changedCheckContent({
      exitCode: 0,
      stdout: gateJson({ diagnostics: only.diagnostics }),
    });
    expect(fitChangedCheckToBudget(bare).staged).toBeUndefined();
  });

  test("a cut page ends with the next-page hint while violations remain, and lists only what was cut", () => {
    const only = fitChangedCheckToBudget(
      changedCheckContent({
        exitCode: 1,
        stdout: gateJson({ violations: bigGate(400).violations }),
      }),
    );
    expect(only.truncation?.nextOffset).toBeDefined();
    expect(only.truncation?.hint).toContain("Call again with offset");
    expect(only.truncation?.lists).toBeUndefined();
  });

  test("the text carries the summary, a newline and the hint, nothing else", async () => {
    const result = await executeChangedCheck("/repo", undefined, async () =>
      bigRun(600),
    );
    const content = changedCheckContent(bigRun(600));
    const hint = (result.structuredContent as ChangedCheckContent).truncation
      ?.hint;
    expect(result.content[0]?.text).toBe(
      `${changedCheckSummary(content)}\n${hint}`,
    );
  });

  test("a result exactly the size of the budget is returned as it is", () => {
    const content = changedCheckContent(bigRun(3));
    const size = JSON.stringify(content).length;
    expect(fitChangedCheckToBudget(content, 0, size)).toBe(content);
    expect(fitChangedCheckToBudget(content, 0, size - 1)).not.toBe(content);
  });

  test("cuts a message past 400 characters, not one of exactly 400", () => {
    const content = changedCheckContent({
      exitCode: 1,
      stdout: gateJson({
        messages: ["a".repeat(399), "b".repeat(400), "c".repeat(401)],
      }),
    });
    expect(fitChangedCheckToBudget(content, 1).messages).toStrictEqual([
      "a".repeat(399),
      "b".repeat(400),
      `${"c".repeat(400)}…`,
    ]);
  });

  test("lists the blocking findings the review plan answers first, without repeating them", () => {
    const finding = (id: string, severity: string) => ({
      id,
      severity,
      message: id,
    });
    const gate = {
      violations: [
        { rule: "r", entityId: "a" },
        { rule: "r", entityId: "b" },
      ],
      diagnostics: [
        finding("other_error", "error"),
        finding("firm_edit_unreviewed", "error"),
        finding("advice", "warning"),
      ],
      qualityDiagnostics: [
        finding("quality_error", "error"),
        finding("firm_edit_unreviewed", "error"),
        finding("quality_advice", "warning"),
      ],
    };
    const ids = (list: readonly Record<string, unknown>[]) =>
      list.map((f) => f.id);
    const withPlan = fitChangedCheckToBudget(
      changedCheckContent({
        exitCode: 1,
        stdout: gateJson({ ...gate, firmEditReviewPlan: [{ id: "p" }] }),
      }),
      1,
    );
    expect(ids(withPlan.diagnostics)).toStrictEqual([
      "firm_edit_unreviewed",
      "other_error",
      "advice",
    ]);
    expect(ids(withPlan.qualityDiagnostics)).toStrictEqual([
      "firm_edit_unreviewed",
      "quality_error",
      "quality_advice",
    ]);
    const withoutPlan = fitChangedCheckToBudget(
      changedCheckContent({ exitCode: 1, stdout: gateJson(gate) }),
      1,
    );
    expect(ids(withoutPlan.diagnostics)).toStrictEqual([
      "other_error",
      "firm_edit_unreviewed",
      "advice",
    ]);
    expect(ids(withoutPlan.qualityDiagnostics)).toStrictEqual([
      "quality_error",
      "firm_edit_unreviewed",
      "quality_advice",
    ]);
  });

  describe("fits the staged file records to what the budget leaves", () => {
    const stagedFiles = (count: number) => ({
      version: "v1",
      files: Array.from({ length: count }, (_, n) => ({
        path: `src/f${n}.ts`,
        requirementIds: [],
      })),
      diagnostics: [{ repeated: 1 }],
    });
    const violations = [
      { rule: "r", entityId: "a" },
      { rule: "r", entityId: "b" },
    ];
    /** The budgets in [from, to] where one more staged file is listed, with its count. */
    const steps = (gate: Record<string, unknown>, from: number, to: number) => {
      const content = changedCheckContent({
        exitCode: 1,
        stdout: gateJson(gate),
      });
      const found: string[] = [];
      let previous = -1;
      for (let budget = from; budget <= to; budget += 1) {
        // An offset past the first violation forces the cut.
        const page = fitChangedCheckToBudget(content, 1, budget);
        expect(JSON.stringify(page).length).toBeLessThanOrEqual(budget);
        const listed = (page.staged as { files: unknown[] }).files.length;
        if (listed !== previous) found.push(`${budget}:${listed}`);
        previous = listed;
      }
      return found;
    };

    test("without owner findings", () => {
      expect(
        steps({ violations, staged: stagedFiles(30) }, 900, 1060),
      ).toStrictEqual(["900:0", "929:1", "969:2", "1011:3", "1052:4"]);
    });

    test("with owner findings", () => {
      expect(
        steps(
          {
            violations,
            staged: stagedFiles(30),
            ownerFindings: [{ symbol: "s" }],
          },
          900,
          1060,
        ),
      ).toStrictEqual(["900:0", "962:1", "1004:2", "1045:3"]);
    });

    test("after a blocking diagnostic that was cut to its share", () => {
      const files = Array.from({ length: 3000 }, (_, n) => `src/f${n}.ts`);
      expect(
        steps(
          {
            violations,
            staged: stagedFiles(60),
            qualityDiagnostics: [
              {
                id: "symbols_manifest_stale",
                severity: "error",
                blocking: true,
                files,
              },
            ],
          },
          2500,
          2560,
        ),
      ).toStrictEqual(["2500:35", "2501:36", "2543:37"]);
    });
  });
});

describe("the verdict rows of a firm-edit review", () => {
  const rows = [
    {
      symbol: "expireKey",
      allowedVerdicts: ["keeps", "changes"],
      why: "w".repeat(500),
    },
  ];
  const bare = [{ symbol: "expireKey", allowedVerdicts: ["keeps", "changes"] }];
  const content = (structuredContent: Record<string, unknown>) =>
    changedCheckContent({
      exitCode: 1,
      stdout: gateJson({
        violations: [],
        diagnostics: [],
        ...structuredContent,
      }),
    });
  // An offset cuts the result whatever its size.
  const cut = (budget: number) =>
    fitChangedCheckToBudget(
      content({ firmEditReviewVerdicts: rows }),
      1,
      budget,
    );

  test("are passed through from the gate, and only when it names them", () => {
    expect(
      content({ firmEditReviewVerdicts: rows }).firmEditReviewVerdicts,
    ).toEqual(rows);
    expect(content({})).not.toHaveProperty("firmEditReviewVerdicts");
    expect(fitChangedCheckToBudget(content({}), 1, 4_000)).not.toHaveProperty(
      "firmEditReviewVerdicts",
    );
  });

  test("lose their reasons when cut, and group past a sixth of the budget", () => {
    const limit = JSON.stringify(bare).length * 6;
    expect(cut(limit).firmEditReviewVerdicts).toStrictEqual(bare);
    expect(cut(limit - 1).firmEditReviewVerdicts).not.toStrictEqual(bare);
  });

  test("keeps the verdicts of every symbol, by its place in the plan", () => {
    const named = (symbol: string) => ({
      requirementId: "REQ-a",
      sourceFile: "src/a.ts",
      symbol,
    });
    const row = (symbol: string, allowedVerdicts: string[]) => ({
      ...named(symbol),
      allowedVerdicts,
      why: "because",
    });
    const plan = { reviews: [named("a"), named("b"), named("c")] };
    const grouped = fitChangedCheckToBudget(
      content({
        firmEditReviewPlan: plan,
        firmEditReviewVerdicts: [
          row("a", ["keeps"]),
          row("b", ["changes"]),
          row("c", ["keeps"]),
          row("d", ["changes"]),
          row("e", []),
        ],
      }),
      1,
      600,
    );
    expect(grouped.firmEditReviewPlan).toEqual(plan);
    expect(grouped.firmEditReviewVerdicts).toStrictEqual([
      { allowedVerdicts: ["keeps"], plan: [0, 2] },
      { allowedVerdicts: ["changes"], plan: [1], others: [named("d")] },
      { allowedVerdicts: [], others: [named("e")] },
    ]);
    // Without a plan every symbol is spelled out.
    expect(
      fitChangedCheckToBudget(
        content({ firmEditReviewVerdicts: [row("a", ["keeps"])] }),
        1,
        60,
      ).firmEditReviewVerdicts,
    ).toStrictEqual([{ allowedVerdicts: ["keeps"], others: [named("a")] }]);
  });
});
