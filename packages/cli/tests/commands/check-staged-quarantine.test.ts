import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";

const kibiCliEntry = path.resolve(__dirname, "../../src/cli.ts");
const TIMEOUT_MS = 240_000;

let root: string;

function kibi(args: string[]) {
  const result = spawnSync("bun", [kibiCliEntry, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: TIMEOUT_MS,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function vcs(...args: string[]): void {
  spawnSync("git", args, { cwd: root, encoding: "utf8" });
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kibi-staged-q-")));
  vcs("init", "-q", "-b", "main");
  vcs("config", "user.email", "t@example.com");
  vcs("config", "user.name", "t");
  kibi(["init"]);
  // The hooks kibi init installs would run this checkout's commits.
  for (const hook of readdirSync(path.join(root, ".git", "hooks"))) {
    rmSync(path.join(root, ".git", "hooks", hook));
  }
  writeFileSync(
    path.join(root, ".kb/requirements/REQ-BAD.md"),
    "---\nid: REQ-BAD\ntitle: Bad\nstatus: wip\ntype: req\n---\n\nMust do a thing.\n",
  );
  // A healthy source, so the store compiles beside the quarantined one.
  mkdirSync(path.join(root, ".kb/scenarios"), { recursive: true });
  writeFileSync(
    path.join(root, ".kb/scenarios/SCEN-OK.md"),
    "---\nid: SCEN-OK\ntitle: Ok\nstatus: active\ntype: scenario\n---\n\nGiven a source, when it compiles, then it is in the store.\n",
  );
  vcs("add", "--all");
  vcs("commit", "-q", "-m", "base");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the staged gate and a quarantined source", () => {
  test(
    "blocks a commit that does not touch the quarantined source",
    () => {
      expect(kibi(["sync"]).status).toBe(0);
      writeFileSync(path.join(root, "notes.txt"), "unrelated\n");
      vcs("add", "notes.txt");

      const gate = kibi(["check", "--staged"]);
      expect(gate.status).toBe(1);
      const output = `${gate.stdout}${gate.stderr}`;
      expect(output).toContain("1 quarantined source(s) block this commit");
      expect(output).toContain(
        ".kb/requirements/REQ-BAD.md [SOURCE_EXTRACTION_FAILED]",
      );

      const dry = kibi(["check", "--staged", "--dry-run"]);
      expect(dry.status).toBe(0);

      // Fixing the source lifts the block.
      writeFileSync(
        path.join(root, ".kb/requirements/REQ-BAD.md"),
        "---\nid: REQ-BAD\ntitle: Bad\nstatus: open\ntype: req\n---\n\nMust do a thing.\n",
      );
      vcs("add", ".kb/requirements/REQ-BAD.md");
      expect(kibi(["sync"]).status).toBe(0);
      expect(`${kibi(["check", "--staged"]).stdout}`).not.toContain(
        "quarantined source(s) block this commit",
      );
    },
    TIMEOUT_MS,
  );

  test(
    "kibi check lists it as source-quarantined and kibi status calls the KB stale",
    () => {
      expect(kibi(["sync"]).status).toBe(0);
      const check = kibi(["check", "--format", "json"]);
      expect(check.status).not.toBe(0);
      const violations = (
        JSON.parse(check.stdout) as {
          structuredContent: { violations: Record<string, unknown>[] };
        }
      ).structuredContent.violations;
      expect(violations).toContainEqual(
        expect.objectContaining({
          rule: "source-quarantined",
          source: ".kb/requirements/REQ-BAD.md",
        }),
      );
      const status = JSON.parse(
        kibi(["status", "--format", "json"]).stdout,
      ) as {
        syncState: string;
        staleReasons: Record<string, unknown>[];
      };
      expect(status.syncState).toBe("stale");
      expect(status.staleReasons).toContainEqual(
        expect.objectContaining({
          code: "source_extraction_failed",
          path: ".kb/requirements/REQ-BAD.md",
          blocking: true,
        }),
      );
      const doctor = kibi(["doctor"]);
      expect(doctor.stdout).toContain(
        "✗ Source quarantine: 1 source(s) quarantined",
      );
    },
    TIMEOUT_MS,
  );

  test(
    "a requirement quarantined for its inventory is a source_quarantined stale reason",
    () => {
      expect(kibi(["sync"]).status).toBe(0);
      writeFileSync(
        path.join(root, ".kb/requirements/REQ-NEW.md"),
        "---\nid: REQ-NEW\ntitle: New\nstatus: open\ntype: req\n---\n\nMust log every request.\n",
      );
      vcs("add", "--all");
      vcs("commit", "-q", "-m", "new");
      const synced = kibi(["sync"]);
      expect(synced.status).toBe(0);
      expect(synced.stderr).toContain("[INVENTORY_INGESTION_FAILED]");
      const status = JSON.parse(
        kibi(["status", "--format", "json"]).stdout,
      ) as {
        staleReasons: Record<string, unknown>[];
      };
      expect(status.staleReasons).toContainEqual(
        expect.objectContaining({
          code: "source_quarantined",
          errorCode: "INVENTORY_INGESTION_FAILED",
          path: ".kb/requirements/REQ-NEW.md",
          blocking: true,
        }),
      );
    },
    TIMEOUT_MS,
  );
});
