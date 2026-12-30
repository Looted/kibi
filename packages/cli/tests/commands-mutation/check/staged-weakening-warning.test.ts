import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkCommand } from "../../../src/commands/check.js";
import * as snapshotKnowledge from "../../../src/traceability/snapshot-knowledge.js";
import {
  captureIo,
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../../helpers/in-process-workspace.js";
import {
  type ReplayCase,
  replayBaseFiles,
  replayHeadFiles,
} from "../../helpers/replay-base-repo.js";

/**
 * The staged gate's warning about a test that lost checks, run in this
 * process over a real repository: it reaches the printed text and the JSON,
 * and never moves the exit code.
 */

const roots: string[] = [];
const restores: Array<() => void> = [];
afterEach(() => {
  mock.restore();
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) removeTempDir(root);
});

function put(root: string, files: Record<string, string>): void {
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    if (content === "") {
      rmSync(absolute, { force: true });
      continue;
    }
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
  git(root, "add -A");
}

function stagedRepo(
  cases: readonly ReplayCase[],
  edit: (head: Record<string, string>) => Record<string, string> = (head) =>
    head,
): string {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace("main");
  roots.push(root);
  put(root, replayBaseFiles(cases));
  git(root, "commit --no-verify -qm base");
  put(root, edit(replayHeadFiles(cases)));
  return root;
}

async function stagedCheck(root: string, format?: "json") {
  const io = captureIo();
  try {
    const { exitCode } = await withCwd(root, () =>
      checkCommand({
        staged: true,
        kbPath: path.join(root, "kb-store"),
        ...(format === undefined ? {} : { format }),
      }),
    );
    return { exitCode, out: io.logs.join("\n") };
  } finally {
    io.restore();
  }
}

const DROPPED: ReplayCase = {
  name: "dropped",
  baseTest: "grep -q 1 src/dropped.txt\n",
  headTest: "true\n",
};

describe("the staged gate's warning about a weakened test", () => {
  test("prints the warning in the text and still exits zero", async () => {
    const root = stagedRepo([DROPPED]);
    const { exitCode, out } = await stagedCheck(root);
    expect(exitCode).toBe(0);
    expect(out).toContain("Warning (does not block the commit): TEST-dropped");
  });

  test("lists it as a non-blocking advisory in the JSON", async () => {
    const root = stagedRepo([DROPPED]);
    const { exitCode, out } = await stagedCheck(root, "json");
    expect(exitCode).toBe(0);
    const content = JSON.parse(out).structuredContent;
    expect(content.advisories).toHaveLength(1);
    expect(content.advisories[0]).toMatchObject({
      id: "test_weakened",
      blocks: "none",
      testId: "TEST-dropped",
    });
  });

  test("a test file the commit deletes is compared with nothing at head", async () => {
    const root = stagedRepo([DROPPED], (head) => ({
      ...head,
      "tests/TEST-dropped.sh": "",
    }));
    const { exitCode, out } = await stagedCheck(root, "json");
    expect(exitCode).toBe(0);
    // Head has no test to run as a control, so the replay cannot confirm.
    const [warning] = JSON.parse(out).structuredContent.advisories;
    expect(warning.id).toBe("test_weakening_unconfirmed");
    expect(warning.evidence).toContain("assertions 1 -> 0");
  });

  test("a base the gate cannot read leaves the commit without a warning, not refused", async () => {
    const root = stagedRepo([DROPPED]);
    const read = spyOn(
      snapshotKnowledge,
      "readBaseSnapshotKnowledge",
    ).mockImplementation(() => {
      // Only the replay of a flagged test reads the base knowledge here.
      throw new Error("base unreadable");
    });
    const { exitCode, out } = await stagedCheck(root, "json");
    expect(read).toHaveBeenCalled();
    expect(exitCode).toBe(0);
    expect(JSON.parse(out).structuredContent.advisories).toBeUndefined();
  });

  test("a rewrite that keeps its check draws no warning", async () => {
    const root = stagedRepo([
      {
        name: "kept",
        baseTest: "grep -q . src/kept.txt\n",
        headTest: "grep -q . src/kept.txt # tightened wording\n",
      },
    ]);
    const { exitCode, out } = await stagedCheck(root, "json");
    expect(exitCode).toBe(0);
    expect(JSON.parse(out).structuredContent.advisories).toBeUndefined();
  });
});
