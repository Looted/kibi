import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";
import { GIT_MISSING_NOT_CHECKED } from "@getkibi/agent-core/version-control";
import {
  findUntrackedDocumentMatches,
  untrackedAuthoredSourceReasons,
} from "../../src/commands/sync/untracked-targets.js";
import { findInlineImplementsComments } from "../../src/operations/migration/inline-implements-comments.js";
import { analyzeChangedFileImpact } from "../../src/public/impact/analyzer.js";
import { withNotChecked } from "../../src/public/operations/check-executor.js";
import { executeReviewFirmEdit } from "../../src/public/operations/firm-edit-review.js";
import {
  resolveActiveBranch,
  resolveBranchAttachment,
} from "../../src/utils/branch-resolver.js";
import {
  alwaysAdvisesNoGit,
  noGitDiagnosticOfResult,
  noGitRepositoryDiagnostic,
} from "../../src/vcs/advisory.js";
import {
  assertGitWorkspace,
  refuseWithoutGit,
} from "../../src/vcs/git-boundary.js";
import {
  authoredSources,
  authoredSourcesSync,
  untrackedWithoutGit,
} from "../../src/vcs/source-inventory.js";
import {
  gitListingFailure,
  probeWorkspaceVcs,
  trackedWithoutGit,
} from "../../src/vcs/workspace-vcs.js";

/**
 * The CLI's own reading of a repository when no Git executable can be found.
 * The process starts with Git; PATH is emptied and no install location is
 * offered, so every `git` this process then spawns by name is missing.
 */

const GIT = Bun.which("git") as string;
const roots: string[] = [];
const saved = { PATH: process.env.PATH, BRANCH: process.env.KIBI_BRANCH };

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = saved.PATH;
  if (saved.BRANCH === undefined)
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
  else process.env.KIBI_BRANCH = saved.BRANCH;
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function temporary(): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-vcs-missing-")),
  );
  roots.push(root);
  return root;
}

function git(root: string, ...args: string[]): void {
  execFileSync(
    GIT,
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd: root, stdio: "pipe" },
  );
}

function write(root: string, file: string, text = `${file}\n`): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function repository(): string {
  const root = temporary();
  git(root, "init", "-q", "-b", "main");
  write(root, ".kb/requirements/REQ-a.md", "---\nid: REQ-a\n---\n");
  write(root, "src/a.ts", "// implements REQ-a\nexport const a = 1;\n");
  git(root, "add", "-A");
  git(root, "commit", "-qm", "init");
  write(root, ".kb/requirements/REQ-b.md", "---\nid: REQ-b\n---\n");
  write(root, ".kb/symbols.yaml", "symbols: []\n");
  return root;
}

/**
 * Spawns by name look PATH up in the environment given at spawn time only when
 * one is passed, so a directory holding no `git` stands in for the machine.
 */
function withoutGit(): void {
  process.env.PATH = temporary();
  overrideGitLookup({ locations: () => [] });
}

/** Whether a bare `git` spawned now would run. */
const gitRuns = () =>
  spawnSync("git", ["--version"], { env: process.env }).status === 0;

describe("the CLI where no Git executable can be found", () => {
  test("classifies the repository as read from its files", () => {
    const root = repository();
    withoutGit();
    expect(gitRuns()).toBe(false);
    const vcs = probeWorkspaceVcs(root);
    expect(vcs).toMatchObject({ kind: "git_missing", branch: "main" });
    expect(gitListingFailure(vcs, new Error("x"))).toMatchObject({
      code: "GIT_NOT_AVAILABLE",
    });
    writeFileSync(path.join(root, ".git", "HEAD"), "nonsense\n");
    expect(probeWorkspaceVcs(root)).toMatchObject({
      kind: "unresolved",
      code: "GIT_NOT_AVAILABLE",
    });
    const bare = temporary();
    process.env.PATH = saved.PATH;
    git(bare, "init", "-q", "--bare");
    withoutGit();
    expect(probeWorkspaceVcs(bare)).toMatchObject({
      kind: "unresolved",
      code: "GIT_NOT_AVAILABLE",
    });
  });

  test("attaches the store of the branch and carries the warning", () => {
    const root = repository();
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    withoutGit();
    expect(resolveActiveBranch(root)).toEqual({
      branch: "main",
      gitMissing: true,
    });
    const attachment = resolveBranchAttachment(root);
    expect(attachment).toMatchObject({ kind: "exact", kbBranch: "main" });
    const diagnostic = noGitRepositoryDiagnostic(attachment as never);
    expect(diagnostic).toMatchObject({
      code: "git_not_found",
      detail: {
        versionControl: "git_missing",
        notChecked: GIT_MISSING_NOT_CHECKED,
      },
    });
    expect(
      noGitDiagnosticOfResult({ versionControl: diagnostic?.detail }),
    ).toEqual(diagnostic);
    expect(alwaysAdvisesNoGit("kb_status")).toBe(true);

    process.env.KIBI_BRANCH = "named";
    expect(resolveActiveBranch(root)).toEqual({
      branch: "named",
      gitMissing: true,
    });
    expect(resolveBranchAttachment(root)).toMatchObject({
      kind: "explicit_override",
    });

    // A legacy literal-named store carries the warning too.
    mkdirSync(path.join(root, ".kb", "branches", "named"), { recursive: true });
    expect(resolveBranchAttachment(root)).toMatchObject({
      kind: "legacy_compat",
      gitMissing: {},
    });
  });

  test("refuses a branch name Git would not accept", () => {
    const root = repository();
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    writeFileSync(path.join(root, ".git", "HEAD"), "ref: refs/heads/a..b\n");
    withoutGit();
    expect(resolveActiveBranch(root)).toMatchObject({
      code: "GIT_NOT_AVAILABLE",
    });
  });

  test("lists what the index tracks", async () => {
    const root = repository();
    withoutGit();
    const tracked = [".kb/requirements/REQ-a.md", "src/a.ts"];
    expect([...(trackedWithoutGit(root) as Set<string>)]).toEqual(tracked);
    expect(JSON.stringify(findInlineImplementsComments(root))).toContain(
      "src/a.ts",
    );
    expect(await authoredSources(root)).toEqual({
      kind: "git",
      tracked: new Set(tracked),
    });
    expect(authoredSourcesSync(root, [".kb", "src/a.ts"])).toEqual({
      kind: "git",
      tracked: new Set(tracked),
    });
    expect(authoredSourcesSync(root, [".k"])).toEqual({
      kind: "git",
      tracked: new Set(),
    });
    expect(untrackedWithoutGit(root)).toEqual([
      ".kb/requirements/REQ-b.md",
      ".kb/symbols.yaml",
    ]);
    expect(
      findUntrackedDocumentMatches(root, ["REQ-b", "REQ-a"]).get("REQ-b"),
    ).toBe(".kb/requirements/REQ-b.md");
    expect(
      untrackedAuthoredSourceReasons(root).map((reason) => reason.path),
    ).toEqual([".kb/requirements/REQ-b.md"]);

    writeFileSync(path.join(root, ".git", "index"), "nonsense");
    expect(() => trackedWithoutGit(root)).toThrow("not a Git index");
    await expect(authoredSources(root)).rejects.toMatchObject({
      code: "GIT_NOT_AVAILABLE",
    });
  });

  test("a healthy or missing repository reads no files", () => {
    const root = repository();
    expect(trackedWithoutGit(root)).toBeNull();
    expect(untrackedWithoutGit(root)).toEqual([]);
    const plain = temporary();
    withoutGit();
    expect(trackedWithoutGit(plain)).toBeNull();
  });

  test("refuses the features that need Git", async () => {
    const root = repository();
    withoutGit();
    expect(() =>
      assertGitWorkspace(root, "impact_review", "kb_author_impact_review"),
    ).toThrow("kb_author_impact_review needs Git");
    const printed: string[] = [];
    const error = console.error;
    console.error = (line: string) => void printed.push(line);
    try {
      expect(refuseWithoutGit(root, "branch_gc", "kibi gc")).toEqual({
        exitCode: 1,
      });
    } finally {
      console.error = error;
    }
    expect(printed.join("\n")).toContain("Error [GIT_NOT_AVAILABLE]: kibi gc");
    await expect(
      analyzeChangedFileImpact({ workspaceRoot: root, staged: true }),
    ).rejects.toMatchObject({ code: "GIT_NOT_AVAILABLE" });
    await expect(
      analyzeChangedFileImpact({
        workspaceRoot: root,
        includeWorkingTreeDiff: true,
      }),
    ).rejects.toMatchObject({ code: "GIT_NOT_AVAILABLE" });
    await expect(
      executeReviewFirmEdit(
        {
          reviews: [
            {
              requirementId: "REQ-a",
              symbol: "a",
              sourceFile: "src/a.ts",
              verdict: "keeps",
              note: "unchanged",
              statementVersion: "x",
            },
          ],
        } as never,
        { workspaceRoot: root } as never,
      ),
    ).rejects.toMatchObject({ code: "GIT_NOT_AVAILABLE" });
  });

  test("a check result names what it did not check", () => {
    const root = repository();
    const result = {
      content: [{ type: "text" as const, text: "No violations found" }],
      structuredContent: { violations: [], count: 0 },
    } as never;
    expect(withNotChecked(result, root)).toBe(result);
    withoutGit();
    const annotated = withNotChecked(result, root);
    expect(annotated.structuredContent).toMatchObject({
      count: 0,
      notChecked: GIT_MISSING_NOT_CHECKED,
    });
    expect(annotated.content?.map((part) => part.text).join("\n")).toContain(
      "NOT CHECKED, because Git is missing",
    );
    expect(
      withNotChecked({ structuredContent: {} } as never, root).content,
    ).toHaveLength(1);
  });
});
