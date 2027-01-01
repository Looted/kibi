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

describe("kibi CLI refusals (end to end)", () => {
  test("an unusable claim key and other expected exits are sent as rejected", async () => {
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
      const model = await runKibi(
        ["model", "--input", "-"],
        workspace,
        env,
        JSON.stringify({
          mode: "requirement",
          text: "The service must retain data for 7 years.",
          source: "docs/spec.md",
          subjectKey: "--",
          propertyKey: "retention_years",
          operator: "eq",
          value: 7,
        }),
      );
      expect(JSON.parse(model.stdout).error.code).toBe("VALIDATION_FAILED");
      const guard = await runKibi(["hooks", "guard", "nope"], workspace, env);
      expect(guard.exitCode).toBe(2);
      // Queued events are sent when a batch is due, so fill one with cheap
      // refusals.
      for (let run = 0; run < 20; run += 1) {
        await runKibi(["graph"], workspace, env);
      }
      const events = collector.batches.flatMap((body) =>
        body.batch.map((event) => event.properties),
      );
      for (const operation of ["model", "hooks guard", "graph"]) {
        expect(
          events.find((event) => event.operation === operation),
        ).toMatchObject({
          status: "rejected",
          error_category:
            operation === "graph" ? "missing_input" : "validation_failed",
          // A checkout was never packed, so it names no build.
          build_commit: null,
        });
      }
    } finally {
      collector.stop();
    }
  }, 180_000);
});
