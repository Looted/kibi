import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";
import { GIT_MISSING_NOT_CHECKED } from "@getkibi/agent-core/version-control";
import { gitCommonDirectory } from "../../../mcp/src/server/workspace-router.js";
import { resolveCurrentBranch } from "../../../opencode/src/plugin-startup.js";
import { checkCommand } from "../../src/commands/check.js";
import { doctorCommand } from "../../src/commands/doctor.js";
import { initCommand } from "../../src/commands/init.js";
import { writeMovedSourceReceipts } from "../../src/commands/legacy-storage-migration.js";
import { statusCommand } from "../../src/commands/status.js";
import { syncCommand } from "../../src/commands/sync.js";
import { csharpProjectUsings } from "../../src/operations/proof/source-code-readers.js";
import { executeCheck } from "../../src/public/operations/check-executor.js";
import {
  captureIo,
  createTempDir,
  isolateKibiEnv,
  removeTempDir,
  withCwd,
} from "../helpers/in-process-workspace.js";

/** The commands a person or agent runs where no Git executable can be found. */

const GIT = Bun.which("git") as string;
const savedPath = process.env.PATH;
const roots: string[] = [];
let restoreEnv: (() => void) | undefined;

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = savedPath;
  restoreEnv?.();
  restoreEnv = undefined;
  for (const root of roots.splice(0)) removeTempDir(root);
});

function temporary(): string {
  const root = realpathSync(createTempDir("kibi-missing-cmd-"));
  roots.push(root);
  return root;
}

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function repository(): string {
  const root = temporary();
  const git = (...args: string[]) =>
    execFileSync(
      GIT,
      ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
      { cwd: root, stdio: "pipe" },
    );
  git("init", "-q", "-b", "main");
  write(root, ".kb/manifest.json", '{ "schemaVersion": 11 }\n');
  write(root, ".gitignore", ".kb/branches/\n");
  write(root, "app/Usings.cs", "global using Acme.Billing;\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  return root;
}

/** Everything the engine needs, and no Git. */
function withoutGit(): void {
  const bin = temporary();
  for (const tool of ["bun", "node", "swipl"]) {
    const found = (savedPath ?? "")
      .split(path.delimiter)
      .map((dir) => path.join(dir, tool))
      .find((file) => path.isAbsolute(file) && existsSync(file));
    if (found !== undefined) symlinkSync(found, path.join(bin, tool));
  }
  process.env.PATH = bin;
  overrideGitLookup({ locations: () => [] });
}

describe("without a Git executable", () => {
  test("the readers of tracked files use the index", () => {
    const root = repository();
    write(root, "moved.md", "moved\n");
    expect(gitCommonDirectory(root)).toBe(path.join(root, ".git"));
    withoutGit();
    expect(csharpProjectUsings(root)).toContain("Acme.Billing");
    expect(csharpProjectUsings(temporary())).not.toContain("Acme.Billing");
    expect(
      writeMovedSourceReceipts(root, [
        { from: "old.md", to: "moved.md" } as never,
      ]),
    ).toEqual(["moved.md"]);
    expect(writeMovedSourceReceipts(temporary(), [])).toEqual([]);
    expect(gitCommonDirectory(root)).toBe(path.join(root, ".git"));
    expect(gitCommonDirectory(temporary())).toBeNull();
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    expect(resolveCurrentBranch(root)).toBe("main");
    expect(resolveCurrentBranch(temporary())).toBe("unknown");
    rmSync(path.join(root, ".git", "HEAD"));
    expect(resolveCurrentBranch(root)).toBe("unknown");
    rmSync(path.join(root, ".git", "objects"), { recursive: true });
    expect(gitCommonDirectory(root)).toBeNull();
  });

  test("init, sync, check, status and doctor warn and name what they skipped", async () => {
    const root = repository();
    restoreEnv = isolateKibiEnv();
    process.env.KIBI_TELEMETRY = "0";
    withoutGit();
    const run = async (command: () => unknown) => {
      const io = captureIo();
      try {
        await withCwd(root, command);
      } finally {
        io.restore();
      }
      return `${io.logText()}\n${io.errorText()}\n${io.warns.join("\n")}`;
    };

    const init = await run(() => initCommand({ hooks: true }));
    expect(init).toContain("Git hooks: NOT CHECKED and not installed");
    expect(init).toContain("! Git is missing");
    const sync = await run(() => syncCommand({ workspaceRoot: root }));
    expect(sync).toContain("Warning: Git is missing");
    const line = "NOT CHECKED, because Git is missing";
    expect(await run(() => checkCommand({}))).toContain(line);
    expect(await run(() => checkCommand({ format: "json" }))).toContain(
      '"notChecked"',
    );
    expect(await run(() => statusCommand({}))).toContain(line);
    expect(await run(() => statusCommand({ format: "json" }))).not.toContain(
      line,
    );
    expect(await run(() => doctorCommand({}))).toContain("Git is missing");

    await expect(
      executeCheck({ changed: true }, {
        workspaceRoot: root,
        clock: () => new Date(),
      } as never),
    ).rejects.toMatchObject({ code: "GIT_NOT_AVAILABLE" });
    const engine = {
      workspaceRoot: root,
      clock: () => new Date(),
      prolog: {},
    } as never;
    await expect(
      executeCheck({ sourceFiles: ["a.ts"], staged: true }, engine),
    ).rejects.toMatchObject({ code: "GIT_NOT_AVAILABLE" });
    expect(GIT_MISSING_NOT_CHECKED.length).toBeGreaterThan(0);
  }, 120_000);
});
