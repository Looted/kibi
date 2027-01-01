import { afterEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  execFileSync,
  isolatedCliSandboxEnv,
  spawnSync,
} from "../helpers/isolated-env.js";
import { KIBI_CLI } from "./workspace.js";

/**
 * A repository on a machine where no Git executable can be found. Kibi reads
 * the branch and the tracked files from the repository itself, keeps
 * recording to that branch's store, names every check it did not run, and
 * refuses when it cannot know the branch.
 */

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function temporary(): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-git-missing-")),
  );
  roots.push(root);
  return root;
}

const GIT = Bun.which("git") as string;

function git(root: string, ...args: string[]): string {
  return String(
    execFileSync(
      GIT,
      ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
      { cwd: root, encoding: "utf8" },
    ),
  );
}

/** The test runner, Node and SWI-Prolog, but no Git. */
function pathWithoutGit(): string {
  const bin = temporary();
  symlinkSync(
    process.execPath,
    path.join(bin, path.basename(process.execPath)),
  );
  const dirs = (process.env.PATH ?? "").split(path.delimiter);
  for (const tool of ["node", "swipl"]) {
    const found = dirs
      .map((dir) => path.join(dir, tool))
      .find((file) => path.isAbsolute(file) && existsSync(file));
    const link = path.join(bin, tool);
    if (found !== undefined && !existsSync(link)) symlinkSync(found, link);
  }
  return bin;
}

const NO_INSTALLED_GIT = path.join(
  import.meta.dir,
  "../helpers/git-locations-preload.ts",
);

let noGitPath: string | undefined;

/** Run the built CLI where it can find no Git. */
function kibi(
  root: string,
  args: string[],
  input?: string,
  overrides: NodeJS.ProcessEnv = {},
) {
  if (noGitPath === undefined || !existsSync(noGitPath))
    noGitPath = pathWithoutGit();
  const result = spawnSync(
    process.execPath,
    ["--preload", NO_INSTALLED_GIT, KIBI_CLI, ...args],
    {
      cwd: root,
      encoding: "utf8",
      env: isolatedCliSandboxEnv({
        GIT_CEILING_DIRECTORIES: path.dirname(root),
        KIBI_TELEMETRY: "0",
        PATH: noGitPath,
        ...overrides,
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

type Envelope = {
  status: string;
  data: Record<string, unknown> | null;
  diagnostics: { code: string; message?: string }[];
  error?: { code: string; message: string };
};

function json(
  root: string,
  args: string[],
  input: unknown = {},
  overrides: NodeJS.ProcessEnv = {},
): Envelope {
  const run = kibi(
    root,
    [...args, "--input", "-"],
    JSON.stringify(input),
    overrides,
  );
  try {
    return JSON.parse(run.stdout) as Envelope;
  } catch {
    throw new Error(
      `${args.join(" ")} printed no envelope: ${run.stdout}${run.stderr}`,
    );
  }
}

const codes = (envelope: Envelope) =>
  envelope.diagnostics.map((diagnostic) => diagnostic.code);

const checks = (envelope: Envelope) =>
  (envelope.data?.notChecked as { check: string }[] | undefined)?.map(
    (entry) => entry.check,
  );

const EVERY_CHECK = [
  "commit_gate",
  "impact_review",
  "code_drift",
  "unapproved_requirements",
  "level_guard",
  "proof_freshness",
  "receipt_history",
  "new_requirement_inventory",
  "renames_and_history",
  "git_hooks",
];

function stores(root: string): string[] {
  const dir = path.join(root, ".kb", "branches");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).map(
    (key) =>
      (
        JSON.parse(
          readFileSync(path.join(dir, key, "branch.json"), "utf8"),
        ) as { branch: string }
      ).branch,
  );
}

function requirement(id: string, title: string) {
  return {
    type: "req",
    id,
    properties: { title, status: "open", text_ref: title, priority: "must" },
  };
}

function document(id: string, title: string): string {
  return `---
title: ${title}
status: open
priority: must
id: ${id}
type: req
---
${title}.
`;
}

/** A repository on `main` with Kibi set up and one commit, made with Git. */
function repository(extra: string[] = []): string {
  const root = temporary();
  git(root, "init", "-q", "-b", "main", ...extra);
  mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
  writeFileSync(
    path.join(root, ".kb", "manifest.json"),
    '{ "schemaVersion": 11 }\n',
  );
  writeFileSync(path.join(root, ".gitignore"), ".kb/branches/\n");
  writeFileSync(
    path.join(root, ".kb", "requirements", "REQ-demo-committed.md"),
    document("REQ-demo-committed", "Invoices are numbered per year"),
  );
  git(root, "add", "-A");
  git(root, "commit", "-qm", "init");
  return root;
}

function found(root: string, query: string): string {
  return JSON.stringify(json(root, ["search"], { query }).data);
}

describe("a repository whose Git cannot be found", () => {
  test("sync and record keep to the branch's store and name what is not checked", () => {
    const root = repository();
    mkdirSync(path.join(root, "src"));
    writeFileSync(
      path.join(root, "src", "export.ts"),
      "export function exportCsv() {}\n",
    );
    git(root, "switch", "-qc", "feature/export");
    // Not tracked and not receipted: sync must leave it out, as Git would.
    writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-demo-stray.md"),
      document("REQ-demo-stray", "Stray drafts are shredded nightly"),
    );

    const sync = kibi(root, ["sync"]);
    expect(sync.status, sync.stderr).toBe(0);
    expect(sync.stderr).toContain(
      "Git is missing: no git executable is on PATH",
    );
    expect(sync.stderr).toContain("ask the person once whether to install it");
    expect(stores(root)).toEqual(["feature/export"]);
    expect(found(root, "invoices numbered")).toContain("REQ-demo-committed");
    expect(json(root, ["query"], { id: "REQ-demo-stray" }).data?.count).toBe(0);

    const upsert = json(
      root,
      ["upsert"],
      requirement("REQ-demo-export", "Reports export as CSV"),
    );
    expect(upsert.status, JSON.stringify(upsert.error)).toBe("success");
    expect(codes(upsert)).toContain("git_not_found");
    const record = json(root, ["record"], {
      statement: "Exports must include a header row.",
      why: "Spreadsheet imports need column names",
      saidBy: "agent",
      code: [{ file: "src/export.ts", symbol: "exportCsv" }],
    });
    expect(record.status, JSON.stringify(record.error)).toBe("success");
    expect(found(root, "export CSV header row")).toContain("REQ-demo-export");
    expect(stores(root)).toEqual(["feature/export"]);

    const status = json(root, ["status"]);
    expect(status.data?.branch).toBe("feature/export");
    expect(status.data?.versionControl).toMatchObject({
      versionControl: "git_missing",
      kbBranch: "feature/export",
    });
    expect(checks(status)).toEqual(EVERY_CHECK);
    expect(codes(status)).toContain("git_not_found");
    expect(
      (status.data?.staleReasons as { code: string; path: string }[]).some(
        (reason) => reason.path?.endsWith("REQ-demo-stray.md"),
      ),
    ).toBe(true);
    expect(status.data?.proofSnapshotAvailable).toBe(false);

    const check = json(root, ["check"]);
    expect(check.status, JSON.stringify(check.error)).toBe("success");
    expect(checks(check)).toEqual(EVERY_CHECK);
    expect(codes(check)).toContain("git_not_found");

    const text = kibi(root, ["check"]);
    expect(text.stdout).toContain("NOT CHECKED, because Git is missing");
    const asJson = kibi(root, ["check", "--format", "json"]);
    expect(asJson.stdout).toContain('"notChecked"');
    const table = kibi(root, ["status"]);
    expect(table.stdout).toContain("NOT CHECKED, because Git is missing");
    const doctor = kibi(root, ["doctor"]);
    expect(doctor.stdout).toContain("Git is missing");
    const init = kibi(root, ["init"]);
    expect(init.status, init.stderr).toBe(0);
    expect(init.stdout).toContain("Git hooks: NOT CHECKED and not installed");

    // Git is back: the same store, and what it tracks, with no second store.
    const back = json(root, ["status"], {}, { PATH: process.env.PATH });
    expect(back.data?.branch).toBe("feature/export");
    expect(back.data?.notChecked).toBeUndefined();
    expect(codes(back)).not.toContain("git_not_found");
    expect(stores(root)).toEqual(["feature/export"]);
  }, 180_000);

  test("features that need Git refuse with GIT_NOT_AVAILABLE", () => {
    const root = repository();
    for (const args of [
      ["check", "--staged"],
      ["hooks", "install"],
      ["gc"],
      ["signoff"],
      ["branch", "ensure"],
    ]) {
      const run = kibi(root, args);
      expect(run.status, args.join(" ")).not.toBe(0);
      expect(run.stdout + run.stderr, args.join(" ")).toContain(
        "GIT_NOT_AVAILABLE",
      );
    }
    for (const [args, input] of [
      [["check"], { changed: true }],
      [["check"], { sourceFiles: ["a.ts"], staged: true }],
      [
        ["review-firm-edit"],
        {
          reviews: [
            {
              requirementId: "REQ-demo-committed",
              symbol: "a",
              sourceFile: "a.ts",
              verdict: "keeps",
              note: "unchanged",
              statementVersion: "x",
            },
          ],
        },
      ],
    ] as const) {
      const refused = json(root, [...args], input);
      expect(refused.status, args.join(" ")).toBe("error");
      expect(JSON.stringify(refused), args.join(" ")).toContain(
        "GIT_NOT_AVAILABLE",
      );
    }
  }, 120_000);

  test("a linked worktree, a submodule and an unborn branch are read", () => {
    const main = repository();
    const linked = path.join(temporary(), "linked");
    git(main, "worktree", "add", "-q", "-b", "topic", linked);

    const parent = temporary();
    git(parent, "init", "-q", "-b", "main");
    git(
      parent,
      "-c",
      "protocol.file.allow=always",
      "submodule",
      "add",
      "-q",
      main,
      "lib",
    );

    const unborn = temporary();
    git(unborn, "init", "-q", "-b", "fresh");
    mkdirSync(path.join(unborn, ".kb"));
    writeFileSync(
      path.join(unborn, ".kb", "manifest.json"),
      '{ "schemaVersion": 11 }\n',
    );

    for (const [root, branch] of [
      [linked, "topic"],
      [path.join(parent, "lib"), "main"],
      [unborn, "fresh"],
    ] as const) {
      const status = json(root, ["status"]);
      expect(status.data?.branch, JSON.stringify(status.error)).toBe(branch);
      expect(checks(status)).toEqual(EVERY_CHECK);
    }
    expect(kibi(linked, ["sync"]).status).toBe(0);
    expect(found(linked, "invoices numbered")).toContain("REQ-demo-committed");
  }, 180_000);

  test("refuses when the branch cannot be known, and writes no store", () => {
    const refusals: [string, () => [string, NodeJS.ProcessEnv?], string][] = [
      [
        "detached HEAD",
        () => {
          const root = repository();
          git(root, "switch", "-q", "--detach");
          return [root];
        },
        "HEAD is detached",
      ],
      [
        "reftable",
        () => {
          const root = repository();
          git(root, "config", "core.repositoryformatversion", "1");
          git(root, "config", "extensions.refStorage", "reftable");
          return [root];
        },
        "reftable",
      ],
      [
        "bare repository",
        () => {
          const root = temporary();
          git(root, "init", "-q", "--bare", "-b", "main");
          return [root];
        },
        "bare repository",
      ],
      [
        "GIT_DIR",
        () => {
          const root = repository();
          return [root, { GIT_DIR: path.join(root, ".git") }];
        },
        "GIT_DIR is set",
      ],
      [
        "GIT_WORK_TREE",
        () => {
          const root = repository();
          return [root, { GIT_WORK_TREE: root }];
        },
        "GIT_WORK_TREE is set",
      ],
      [
        "unreadable .git file",
        () => {
          const root = temporary();
          writeFileSync(path.join(root, ".git"), "not a link\n");
          return [root];
        },
        "malformed",
      ],
      [
        "broken gitdir",
        () => {
          const root = temporary();
          writeFileSync(path.join(root, ".git"), "gitdir: /nowhere/at/all\n");
          return [root];
        },
        "not a directory",
      ],
      [
        "malformed HEAD",
        () => {
          const root = repository();
          writeFileSync(path.join(root, ".git", "HEAD"), "nonsense\n");
          return [root];
        },
        "does not name a branch",
      ],
      [
        "rebase",
        () => {
          const root = repository();
          mkdirSync(path.join(root, ".git", "rebase-merge"));
          return [root];
        },
        "a rebase is in progress",
      ],
      [
        "split index",
        () => {
          const root = repository();
          git(root, "update-index", "--split-index");
          return [root];
        },
        "split or sparse index",
      ],
    ];
    if (process.getuid?.() !== 0)
      refusals.push([
        "unreadable HEAD",
        () => {
          const root = repository();
          chmodSync(path.join(root, ".git", "HEAD"), 0o000);
          return [root];
        },
        "cannot be read",
      ]);

    for (const [name, make, reason] of refusals) {
      const [root, env] = make();
      for (const refused of [
        json(root, ["status"], {}, env),
        json(
          root,
          ["upsert"],
          requirement("REQ-demo-export", "Reports export as CSV"),
          env,
        ),
      ]) {
        expect(refused.error?.code, `${name}: ${JSON.stringify(refused)}`).toBe(
          "GIT_NOT_AVAILABLE",
        );
        expect(refused.error?.message, name).toContain(reason);
      }
      expect(kibi(root, ["sync"], undefined, env).status, name).not.toBe(0);
      expect(stores(root), name).toEqual([]);
    }
  }, 240_000);
});
