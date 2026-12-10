import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as fsPromises from "node:fs/promises";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  FixtureIntegrityError,
  readWorkspaceSources,
  runCodexCell,
} from "../runtime/codex-cell-runner";
import {
  CallerScoreInjectionError,
  type TargetHost,
} from "../runtime/codex-cell-types";
import { FixtureSetupError } from "../runtime/fixture-kb-setup";
import { ProcessControlError } from "../runtime/process";
import { skillOptHostImplementation } from "../runtime/skillopt-host-registry";
import {
  HAPPY_STDOUT,
  cleanupRoots,
  fakeBroker,
  fixture,
  predicateFinalState,
  request,
  roots,
  sealedEvidence,
} from "./fixtures/codex-cell-runner-fixtures";
import { evaluatorManifest } from "./fixtures/evaluator-authority-fixtures";

afterEach(cleanupRoots);

function cellOptions(
  publicFixture: Awaited<ReturnType<typeof fixture>>,
  artifactRoot: string,
  extras: Record<string, unknown> = {},
) {
  return {
    request: request(publicFixture.hash),
    fixtureRoot: publicFixture.root,
    sourceWorktree: process.cwd(),
    artifactRoot,
    targetSkill: "kibi-usage" as const,
    codexExecutable: process.execPath,
    bwrapExecutable: "/usr/bin/bwrap",
    env: process.env,
    finalStateRequests: [{ tool: "kb_status" as const, args: {} }],
    evaluatorManifest: evaluatorManifest("predicate"),
    hiddenMarkers: [],
    pricingHash: "e".repeat(64),
    priceAmount: 0,
    timeoutMs: 1_000,
    ...extras,
  };
}

function dependencies(
  extras: Partial<Parameters<typeof runCodexCell>[1]> = {},
) {
  return {
    prepareLogin: async ({
      privateCodexHome,
    }: { privateCodexHome: string }) => ({
      mode: "file" as const,
      env: { CODEX_HOME: privateCodexHome },
      realCodexHome: "/private/real-codex",
    }),
    stageBroker: async (workspace: Parameters<typeof fakeBroker>[0]) =>
      fakeBroker(workspace),
    probeMcp: async () => ({ toolNames: ["kb_status"] }),
    run: async () => ({
      argv: [],
      stdout: HAPPY_STDOUT,
      stderr: "",
      exitCode: 0,
      signal: null,
    }),
    finalState: async () => predicateFinalState(),
    diagnosticReceipt: async () => '{"tool":"kb_status"}\n',
    evaluateSealedEvidence: async ({
      finalState,
    }: {
      finalState: string;
    }) => sealedEvidence(finalState),
    clock: () => new Date("2026-07-23T11:00:00Z"),
    ...extras,
  };
}

describe("codex-cell-runner remaining rejection and assembly paths", () => {
  test("rejects caller-supplied receipts before execution", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-receipt-injection-"),
    );
    roots.push(artifactRoot);
    await expect(
      runCodexCell(
        cellOptions(publicFixture, artifactRoot, { receipt: { score: 100 } }),
        dependencies(),
      ),
    ).rejects.toBeInstanceOf(CallerScoreInjectionError);
  });

  test("rejects a fixture hash mismatch before login", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-integrity-"),
    );
    roots.push(artifactRoot);
    let logins = 0;
    await expect(
      runCodexCell(
        {
          ...cellOptions(publicFixture, artifactRoot),
          request: request("0".repeat(64)),
        },
        dependencies({
          prepareLogin: async ({ privateCodexHome }) => {
            logins += 1;
            return {
              mode: "file",
              env: { CODEX_HOME: privateCodexHome },
              realCodexHome: "/private/real-codex",
            };
          },
        }),
      ),
    ).rejects.toBeInstanceOf(FixtureIntegrityError);
    expect(logins).toBe(0);
  });

  test("replays interrupted process control and rethrows unexpected run errors", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-interrupt-"),
    );
    roots.push(artifactRoot);
    const interrupted = await runCodexCell(
      cellOptions(publicFixture, artifactRoot),
      dependencies({
        run: async (argv) => {
          throw new ProcessControlError("interrupted", {
            argv,
            stdout: JSON.stringify({ type: "thread.started" }),
            stderr: "ctrl-c",
            exitCode: -1,
            signal: "SIGINT",
          });
        },
      }),
    );
    expect(interrupted.receipt.result.status).toBe("interrupted");

    await expect(
      runCodexCell(
        cellOptions(publicFixture, artifactRoot, {
          request: {
            ...request(publicFixture.hash),
            episodeId: "00000000-0000-4000-8000-000000000013",
          },
        }),
        dependencies({
          run: async () => {
            throw new TypeError("host_pipe_broke");
          },
        }),
      ),
    ).rejects.toThrow("host_pipe_broke");
  });

  test("assembles a body-only candidate", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-candidate-"),
    );
    roots.push(artifactRoot);
    const completed = await runCodexCell(
      cellOptions(publicFixture, artifactRoot, {
        candidate: { body: "Use Kibi through MCP only.\n" },
      }),
      dependencies({
        stageBroker: async (workspace) => {
          const assembled = await Bun.file(
            join(workspace.target, ".agents/skills/kibi-usage/SKILL.md"),
          ).text();
          expect(assembled).toContain("Use Kibi through MCP only.");
          const broker = fakeBroker(workspace);
          await writeFile(broker.tracePath, '{"kind":"tools/call"}\n');
          return broker;
        },
      }),
    );
    expect(completed.receipt.result.status).toBe("completed");
  });

  test("removes a private temp root it could not lock down and reports why", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-temp-root-"),
    );
    roots.push(artifactRoot);
    const created: string[] = [];
    const realChmod = fsPromises.chmod;
    const chmod = spyOn(fsPromises, "chmod").mockImplementation((async (
      path: string,
      mode: number,
    ) => {
      if (!String(path).includes("kibi-cell-")) return realChmod(path, mode);
      created.push(String(path));
      throw new Error("chmod refused");
    }) as never);
    try {
      await expect(
        runCodexCell(cellOptions(publicFixture, artifactRoot), dependencies()),
      ).rejects.toThrow("chmod refused");
    } finally {
      chmod.mockRestore();
    }
    expect(created.length).toBeGreaterThan(0);
    for (const path of created) {
      await expect(access(path)).rejects.toThrow();
    }
  });

  test("reads nested workspace sources in name order", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "skillopt-cell-sources-"));
    roots.push(workspace);
    await mkdir(join(workspace, "src", "lib"), { recursive: true });
    await writeFile(join(workspace, "src", "b.ts"), "b\n");
    await writeFile(join(workspace, "src", "lib", "a.ts"), "a\n");
    expect(await readWorkspaceSources(workspace)).toStrictEqual({
      "src/b.ts": "b\n",
      "src/lib/a.ts": "a\n",
    });
  });

  test("keeps the raw host stream beside a normalized transcript", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-normalized-"),
    );
    roots.push(artifactRoot);
    const deps = dependencies();
    const codex = skillOptHostImplementation("codex").targetHost(deps);
    const normalizing: TargetHost = {
      ...codex,
      prepareLaunch: async (input) => ({
        ...(await codex.prepareLaunch(input)),
        normalizeTranscript: (raw) => raw,
      }),
    };
    const completed = await runCodexCell(
      cellOptions(publicFixture, artifactRoot),
      { ...deps, targetHost: normalizing },
    );
    expect(
      await readFile(
        join(completed.artifactDirectory, "raw-codex-stream.jsonl"),
        "utf8",
      ),
    ).toBe(HAPPY_STDOUT);
  });

  test("a host that confirms its MCP connection keeps its asks beside the receipt", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-confirmed-"),
    );
    roots.push(artifactRoot);
    const deps = dependencies({
      stageBroker: async (workspace) => {
        const broker = fakeBroker(workspace);
        await writeFile(broker.tracePath, '{"kind":"tools/call"}\n');
        return broker;
      },
    });
    const codex = skillOptHostImplementation("codex").targetHost(deps);
    let seen: { cwd: string; argv: readonly string[] } | undefined;
    const confirming: TargetHost = {
      ...codex,
      confirmMcpReady: async ({ argv, cwd }) => {
        seen = { argv, cwd };
        return { ready: true, attempts: [{ attempt: 1, status: "connected" }] };
      },
    };
    const completed = await runCodexCell(
      cellOptions(publicFixture, artifactRoot),
      { ...deps, targetHost: confirming },
    );
    expect(completed.receipt.result.status).toBe("completed");
    expect(seen?.argv[0]).toBe(process.execPath);
    expect(
      JSON.parse(
        await readFile(
          join(completed.artifactDirectory, "codex-mcp-readiness.json"),
          "utf8",
        ),
      ),
    ).toEqual({
      ready: true,
      attempts: [{ attempt: 1, status: "connected" }],
    });
  });

  test("a host that never reports Kibi connected is an infrastructure failure, not an agent run", async () => {
    const publicFixture = await fixture();
    const artifactRoot = await mkdtemp(
      join(tmpdir(), "skillopt-cell-unconfirmed-"),
    );
    roots.push(artifactRoot);
    let hostRuns = 0;
    const deps = dependencies({
      run: async () => {
        hostRuns += 1;
        throw new TypeError("host_must_not_run");
      },
    });
    const codex = skillOptHostImplementation("codex").targetHost(deps);
    const failing: TargetHost = {
      ...codex,
      confirmMcpReady: async () => ({
        ready: false,
        attempts: [
          { attempt: 1, status: "absent" },
          { attempt: 2, status: "failed" },
        ],
      }),
    };
    const completed = await runCodexCell(
      cellOptions(publicFixture, artifactRoot),
      { ...deps, targetHost: failing },
    );
    expect(hostRuns).toBe(0);
    expect(completed.receipt.result.status).toBe("infrastructure-failure");
    const readiness = JSON.parse(
      await readFile(
        join(completed.artifactDirectory, "codex-mcp-readiness.json"),
        "utf8",
      ),
    );
    expect(readiness.ready).toBe(false);
    expect(readiness.attempts).toHaveLength(2);
  });

  test("dispatches each fixtureSetup mode through the staged CLI", async () => {
    const source = await mkdtemp(join(tmpdir(), "skillopt-cell-setup-src-"));
    roots.push(source);
    await mkdir(join(source, "packages/cli/dist"), { recursive: true });
    await mkdir(join(source, "packages/cli/src/public"), { recursive: true });
    await symlink(
      resolve(import.meta.dir, "../../../packages/cli/src/public/skills"),
      join(source, "packages/cli/src/public/skills"),
    );
    await writeFile(
      join(source, "packages/cli/dist/cli.js"),
      "console.error('staged cli disabled'); process.exit(1);\n",
    );
    for (const [index, fixtureSetup] of [
      "thin_root_kb",
      "seeded_fresh_kb",
      "seeded_stale_kb",
      "generated_coordinate_divergence",
      "seeded_uncovered_kb",
      "seeded_safe_mutation_kb",
      "seeded_governed_area_kb",
      "seeded_precondition_kb",
      "seeded_consistency_kb",
      "seeded_unresolved_rule_kb",
      "seeded_joint_contradiction_kb",
      "seeded_dirty_kb",
      "seeded_decision_kb",
    ].entries()) {
      const publicFixture = await fixture();
      const artifactRoot = await mkdtemp(
        join(tmpdir(), `skillopt-cell-setup-${index}-`),
      );
      roots.push(artifactRoot);
      await expect(
        runCodexCell(
          cellOptions(publicFixture, artifactRoot, {
            sourceWorktree: source,
            request: {
              ...request(publicFixture.hash),
              episodeId: `00000000-0000-4000-8000-${String(30 + index).padStart(12, "0")}`,
            },
            evaluatorManifest: {
              ...evaluatorManifest("predicate"),
              fixtureSetup,
            },
          }),
          dependencies(),
        ),
      ).rejects.toBeInstanceOf(FixtureSetupError);
    }
  });
});
