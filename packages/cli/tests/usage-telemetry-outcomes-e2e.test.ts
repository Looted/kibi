import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const KIBI_BIN = path.resolve(import.meta.dir, "../bin/kibi");
const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function temporaryDirectory(prefix: string): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temporaryRoots.push(directory);
  return directory;
}

type Batch = { batch: { properties: Record<string, unknown> }[] };

/** A local stand-in for the PostHog batch endpoint. */
function startCollector(): { url: string; batches: Batch[]; stop: () => void } {
  const batches: Batch[] = [];
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(request) {
      if (new URL(request.url).pathname === "/batch/") {
        batches.push((await request.json()) as Batch);
      }
      return Response.json({ status: 1 });
    },
  });
  return {
    url: `http://127.0.0.1:${server.port}`,
    batches,
    stop: () => server.stop(true),
  };
}

/** Runs the real kibi binary, with `input` on stdin. */
async function runKibi(
  args: string[],
  cwd: string,
  env: Record<string, string>,
  input?: string,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const child = Bun.spawn(["node", KIBI_BIN, ...args], {
    cwd,
    env: {
      PATH: process.env.PATH ?? "",
      HOME: cwd,
      LANG: "C.UTF-8",
      LC_ALL: "C.UTF-8",
      // The changeset claims check sets this to see which routes a test ran.
      ...(process.env.KIBI_ROUTE_TRACE === undefined
        ? {}
        : { KIBI_ROUTE_TRACE: process.env.KIBI_ROUTE_TRACE }),
      ...env,
    },
    stdin: input === undefined ? "ignore" : new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { exitCode, stdout, stderr };
}

function gitWorkspace(
  workspace: string = temporaryDirectory("kibi-outcome-private-repo-"),
): string {
  fs.mkdirSync(workspace, { recursive: true });
  const git = (...args: string[]) =>
    spawnSync("git", args, { cwd: workspace, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git(
    "-c",
    "user.email=dev@example.invalid",
    "-c",
    "user.name=dev",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "init",
  );
  return workspace;
}

describe("kibi CLI telemetry outcomes (end to end)", () => {
  test("a refused payload is sent as rejected with its code, and never its content", async () => {
    const workspace = gitWorkspace();
    const state = temporaryDirectory("kibi-outcome-state-");
    const collector = startCollector();
    try {
      const env = {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: state,
        KIBI_TELEMETRY_HOST: collector.url,
      };
      expect(
        (await runKibi(["init", "--no-hooks"], workspace, env)).exitCode,
      ).toBe(0);
      const invalid = await runKibi(
        ["upsert", "--input", "-"],
        workspace,
        env,
        JSON.stringify({
          type: "req",
          id: "REQ-secret-customer-rule",
          properties: { title: "Secret customer rule", status: "bogus" },
        }),
      );
      expect(invalid.exitCode).toBe(2);
      // The JSON route prints the error once, in the result on stdout, and
      // points stderr at it.
      expect(invalid.stdout).toContain("Entity validation failed");
      expect(invalid.stderr).toContain(
        "see error.message in the JSON result on stdout",
      );
      const malformed = await runKibi(
        ["upsert", "--input", "-"],
        workspace,
        env,
        "{}",
      );
      expect(malformed.exitCode).toBe(2);
      // The same entity again: a retry after a refusal.
      const retried = await runKibi(
        ["upsert", "--input", "-"],
        workspace,
        env,
        JSON.stringify({
          type: "req",
          id: "REQ-secret-customer-rule",
          properties: { title: "Secret customer rule", status: "bogus" },
          relationships: [
            {
              type: "relates_to",
              from: "REQ-secret-customer-rule",
              to: "REQ-other",
            },
          ],
        }),
      );
      expect(retried.exitCode).toBe(2);
      for (const query of ["zebra quantum ledger", "zebra quantum ledger"]) {
        await runKibi(["search", query, "--format", "json"], workspace, env);
      }
      // Twenty queued events make the next command's flush due.
      for (let index = 0; index < 14; index += 1) {
        await runKibi(["status"], workspace, env);
      }

      const events = collector.batches
        .flatMap((batch) => batch.batch)
        .map((event) => event.properties);
      const outcomes = events
        .filter((event) => event.operation === "upsert")
        .map((event) => [event.status, event.error_category, event.exit_code]);
      expect(outcomes).toEqual([
        ["rejected", "entity_validation_failed", 2],
        ["rejected", "validation_failed", 2],
        ["rejected", "entity_validation_failed", 2],
      ]);
      const upserts = events.filter((event) => event.operation === "upsert");
      expect(upserts[0]).toMatchObject({
        validation_rule: "enum",
        validation_field: "status",
        issue_count: "1",
        dry_run: false,
        relationship_count: null,
        attempt: "1",
        prior_outcome: null,
      });
      expect(upserts[1]).toMatchObject({ attempt: null, dry_run: false });
      expect(upserts[2]).toMatchObject({
        attempt: "2",
        prior_outcome: "rejected",
        relationship_count: "1",
      });
      const searches = events.filter((event) => event.operation === "search");
      expect(searches.map((event) => event.search_repeat)).toEqual([
        false,
        true,
      ]);
      expect(searches[0]).toMatchObject({
        result_count: "0",
        returned_count_bucket: "0",
        high_confidence_count_bucket: "0",
        abstained: true,
        hints_shown: false,
      });
      const status = events.find((event) => event.operation === "status");
      expect(status).toMatchObject({
        status: "success",
        error_category: null,
        error_class: null,
        telemetry_version: 2,
      });
      const payload = JSON.stringify(collector.batches);
      expect(payload).not.toContain("secret");
      expect(payload).not.toContain("bogus");
      expect(payload).not.toContain("zebra");
      expect(payload).not.toContain("REQ-other");
      expect(payload).not.toContain(workspace);
    } finally {
      collector.stop();
    }
  }, 240_000);

  test("a retry marker stays on the machine as a one-way hash, never the raw entity id", async () => {
    const workspace = gitWorkspace();
    const state = temporaryDirectory("kibi-outcome-state-");
    const collector = startCollector();
    try {
      const env = {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: state,
        KIBI_TELEMETRY_HOST: collector.url,
      };
      expect(
        (await runKibi(["init", "--no-hooks"], workspace, env)).exitCode,
      ).toBe(0);
      const payload = JSON.stringify({
        type: "req",
        id: "REQ-private-retry-target",
        properties: { title: "Private retry target", status: "bogus" },
      });
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const refused = await runKibi(
          ["upsert", "--input", "-"],
          workspace,
          env,
          payload,
        );
        expect(refused.exitCode).toBe(2);
      }

      const recentFile = path.join(state, "telemetry-recent.json");
      const recent = JSON.parse(fs.readFileSync(recentFile, "utf8")) as {
        calls: { k: unknown }[];
      };
      const keys = recent.calls.map((call) => call.k);
      // Both upserts recorded the same retry marker, as a short hex hash.
      expect(keys.length).toBeGreaterThanOrEqual(2);
      for (const key of keys) expect(key).toMatch(/^[0-9a-f]{16}$/);
      expect(new Set(keys).size).toBe(1);
      const marker = keys[0] as string;

      // No file Kibi keeps holds the raw id, and only the local recall file
      // holds the marker: nothing queued to send carries it.
      for (const name of fs.readdirSync(state, { recursive: true })) {
        const file = path.join(state, String(name));
        if (!fs.statSync(file).isFile()) continue;
        const text = fs.readFileSync(file, "utf8");
        expect(text).not.toContain("REQ-private-retry-target");
        expect(text).not.toContain(workspace);
        if (file !== recentFile) expect(text).not.toContain(marker);
      }
      const sent = JSON.stringify(collector.batches);
      expect(sent).not.toContain("REQ-private-retry-target");
      expect(sent).not.toContain(marker);
    } finally {
      collector.stop();
    }
  }, 240_000);

  test("kibi proof run-steps validation failures and kb_model composite refusals are rejected, not errors", async () => {
    const workspace = gitWorkspace();
    const state = temporaryDirectory("kibi-outcome-state-");
    const collector = startCollector();
    try {
      const env = {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: state,
        KIBI_TELEMETRY_HOST: collector.url,
      };
      expect(
        (await runKibi(["init", "--no-hooks"], workspace, env)).exitCode,
      ).toBe(0);
      const stepsDir = path.join(workspace, "proof", "steps");
      fs.mkdirSync(stepsDir, { recursive: true });
      fs.writeFileSync(
        path.join(stepsDir, "TEST-ok.json"),
        JSON.stringify({
          test_id: "TEST-ok",
          steps: [["node", "-e", "process.exit(0)"]],
        }),
      );
      fs.writeFileSync(
        path.join(stepsDir, "TEST-wrong.json"),
        JSON.stringify({
          test_id: "TEST-other",
          steps: [["node", "-e", "process.exit(0)"]],
        }),
      );
      const okSingle = await runKibi(
        ["proof", "run-steps", "proof/steps/TEST-ok.json"],
        workspace,
        env,
      );
      expect(okSingle.exitCode).toBe(0);
      const badSingle = await runKibi(
        ["proof", "run-steps", "proof/steps/TEST-wrong.json"],
        workspace,
        env,
      );
      expect(badSingle.exitCode).toBe(1);
      expect(badSingle.stderr).toContain("Error [VALIDATION_FAILED]:");
      const badModel = await runKibi(
        ["model", "--input", "-"],
        workspace,
        env,
        JSON.stringify({ mode: "predicates" }),
      );
      expect(badModel.exitCode).toBe(2);
      const modelEnvelope = JSON.parse(badModel.stdout);
      expect(modelEnvelope.error).toMatchObject({
        code: "VALIDATION_FAILED",
        message: "text is required when mode is predicates",
        retryable: false,
      });
      // Twenty queued events make the next command's flush due.
      for (let index = 0; index < 17; index += 1) {
        await runKibi(["status"], workspace, env);
      }
      const events = collector.batches
        .flatMap((batch) => batch.batch)
        .map((event) => event.properties);
      const proofFailure = events.find(
        (event) =>
          event.operation === "proof run-steps" && event.status !== "success",
      );
      expect(proofFailure).toMatchObject({
        status: "rejected",
        error_category: "validation_failed",
        error_class: null,
      });
      const modelFailure = events.find((event) => event.operation === "model");
      expect(modelFailure).toMatchObject({
        status: "rejected",
        error_category: "validation_failed",
        error_class: null,
        validation_rule: "required",
        validation_field: "text",
      });
    } finally {
      collector.stop();
    }
  }, 240_000);
});

describe("kibi CLI skill load telemetry (end to end)", () => {
  test("a skill loaded through the CLI marks later operations in that workspace", async () => {
    // The workspace sits below a plain parent directory, the way repositories
    // sit below a home directory.
    const parent = temporaryDirectory("kibi-skill-load-parent-");
    const workspace = gitWorkspace(path.join(parent, "repo"));
    const subdirectory = path.join(workspace, "packages", "app");
    fs.mkdirSync(subdirectory, { recursive: true });
    const other = gitWorkspace();
    const state = temporaryDirectory("kibi-skill-load-state-");
    const collector = startCollector();
    try {
      const env = {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: state,
        KIBI_TELEMETRY_HOST: collector.url,
      };
      for (const root of [workspace, other]) {
        expect(
          (await runKibi(["init", "--no-hooks"], root, env)).exitCode,
        ).toBe(0);
      }
      const loadSkill = ["skills", "load", "kibi-usage", "--format", "json"];
      const before = await runKibi(["status"], workspace, env);
      // A load in the parent directory marks that directory only.
      const parentLoad = await runKibi(loadSkill, parent, env);
      const afterParentLoad = await runKibi(["status"], workspace, env);
      // A load run from a subdirectory marks the workspace it resolves to.
      const load = await runKibi(loadSkill, subdirectory, {
        ...env,
        KIBI_WORKSPACE: workspace,
      });
      expect(load.exitCode).toBe(0);
      expect(load.stdout).toContain('"sourceType": "bundled"');
      const after = await runKibi(["status"], workspace, env);
      const elsewhere = await runKibi(["status"], other, env);
      expect(
        [before, parentLoad, afterParentLoad, after, elsewhere].map(
          (run) => run.exitCode,
        ),
      ).toEqual([0, 0, 0, 0, 0]);
      // Twenty queued events make the next command's flush due.
      for (let index = 0; index < 16; index += 1) {
        await runKibi(["status"], other, env);
      }
      const events = collector.batches
        .flatMap((body) => body.batch)
        .map((event) => event.properties)
        .filter((properties) => properties.operation !== "init")
        .slice(0, 6);
      expect(
        events.map((properties) => [
          properties.operation,
          properties.skill_loaded_before,
        ]),
      ).toEqual([
        ["status", false],
        ["skills load", false],
        ["status", false],
        ["skills load", false],
        ["status", true],
        ["status", false],
      ]);
      const sent = JSON.stringify(collector.batches);
      expect(sent).not.toContain(parent);
      expect(sent).not.toContain(other);
    } finally {
      collector.stop();
    }
  }, 120_000);
});
