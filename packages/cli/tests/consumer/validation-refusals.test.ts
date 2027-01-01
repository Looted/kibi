import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isolatedCliSandboxEnv, spawnSync } from "../helpers/isolated-env.js";
import { KIBI_CLI } from "./workspace.js";

/**
 * A call Kibi cannot answer is refused with a code the caller can branch on,
 * on the CLI JSON route and on the command line, not reported as a failure of
 * the tool.
 */

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** Keeps the CLI under test from finding the installed Git outside PATH. */
const GIT_ONLY_AT = path.join(
  import.meta.dir,
  "../helpers/git-locations-preload.ts",
);

function kibi(
  root: string,
  args: string[],
  input?: string,
  env: NodeJS.ProcessEnv = {},
) {
  const result = spawnSync(
    process.execPath,
    ["--preload", GIT_ONLY_AT, KIBI_CLI, ...args],
    {
      cwd: root,
      encoding: "utf8",
      env: isolatedCliSandboxEnv({
        GIT_CEILING_DIRECTORIES: path.dirname(root),
        KIBI_TELEMETRY: "0",
        ...env,
      }),
      ...(input === undefined ? {} : { input }),
    },
  );
  return {
    status: result.status,
    stdout: String(result.stdout),
    stderr: String(result.stderr),
  };
}

function workspace(): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-refusals-")),
  );
  roots.push(root);
  expect(kibi(root, ["init"]).status).toBe(0);
  return root;
}

function query(root: string, input: unknown) {
  const run = kibi(root, ["query", "--input", "-"], JSON.stringify(input));
  return {
    status: run.status,
    envelope: JSON.parse(run.stdout) as {
      status: string;
      error?: { code: string; message: string; retryable: boolean };
    },
  };
}

describe("kibi query refusals", () => {
  test("an input it cannot answer is VALIDATION_FAILED and not retryable", () => {
    const root = workspace();
    for (const [input, field] of [
      [{ offset: -1 }, "offset"],
      [{ includeBody: true }, "includeBody"],
      [{ type: "req", predicate: "p" }, "Typed fact filters"],
    ] as const) {
      const { status, envelope } = query(root, input);
      expect(status).toBe(1);
      expect(envelope.status).toBe("error");
      expect(envelope.error).toMatchObject({
        code: "VALIDATION_FAILED",
        retryable: false,
      });
      expect(envelope.error?.message).toContain(field);
    }
  });

  test("an oversized limit is the largest page, not a refusal", () => {
    const root = workspace();
    const { status, envelope } = query(root, { limit: 1e300 });
    expect(status).toBe(0);
    expect(envelope.status).toBe("success");
  });
});

describe("kibi query with an oversized page", () => {
  test("a typed fact question answers with a page, not a stack overflow", () => {
    const root = workspace();
    for (const question of [
      { predicate: "x" },
      { factKind: "predicate_schema" },
      { factKind: "subject" },
      { subjectKey: "s", propertyKey: "p" },
    ]) {
      for (const page of [
        { limit: 1e8 },
        { limit: 1e300 },
        { limit: 1e300, offset: 1e300 },
        { offset: 1e300 },
      ]) {
        const { status, envelope } = query(root, { ...question, ...page });
        expect({ question, page, status, error: envelope.error }).toEqual({
          question,
          page,
          status: 0,
          error: undefined,
        });
        expect(envelope.status).toBe("success");
      }
    }
  }, 120_000);
});

describe("kibi prove selector refusals", () => {
  test("a blank integration selector prints VALIDATION_FAILED and exits 1", () => {
    const root = workspace();
    for (const args of [
      ["--integration", " "],
      ["--integration", ""],
      ["--all", "--integration-except", " "],
      ["--integration", "a,,b"],
    ]) {
      const run = kibi(root, ["prove", ...args, "--list"]);
      expect(run.status).toBe(1);
      expect(run.stderr).toContain(
        `Error [VALIDATION_FAILED]: prove: ${args.includes("--integration-except") ? "--integration-except" : "--integration"} contains an empty integration id`,
      );
      expect(run.stdout).toBe("");
    }
  });

  test("an unmatched integration selector prints VALIDATION_FAILED", () => {
    const root = workspace();
    const run = kibi(root, ["prove", "--integration", "nope", "--list"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(
      "Error [VALIDATION_FAILED]: prove: no proof-bearing tests match the integration selector (integrations: nope)",
    );
  });
});

describe("kibi check --changed without a usable Git", () => {
  test("is refused with GIT_REQUIRED, GIT_NOT_AVAILABLE or GIT_REPOSITORY_UNREADABLE, never a failed build", () => {
    const emptyPath = mkdtempSync(path.join(os.tmpdir(), "kibi-empty-path-"));
    roots.push(emptyPath);
    const cases = [
      { code: "GIT_REQUIRED", dotGit: false, env: {} },
      { code: "GIT_NOT_AVAILABLE", dotGit: true, env: { PATH: emptyPath } },
      { code: "GIT_REPOSITORY_UNREADABLE", dotGit: true, env: {} },
    ];
    for (const { code, dotGit, env } of cases) {
      const root = workspace();
      if (dotGit) mkdirSync(path.join(root, ".git"));
      const run = kibi(root, ["check", "--changed"], undefined, env);
      expect({ code, status: run.status }).toEqual({ code, status: 1 });
      expect(run.stderr).toContain(`Error [${code}]:`);
      expect(run.stderr).not.toContain("Could not build the index");
    }
  });
});
