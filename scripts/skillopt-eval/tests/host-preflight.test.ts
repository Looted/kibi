import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CampaignDependencies } from "../campaign-workflow";
import { hostPreflightMain } from "../host-preflight";
import { SKILLOPT_HOST_ENV } from "../runtime/skillopt-host";

// TEST-skillopt-opencode-host

const savedEnv = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});

async function captured(run: () => Promise<number>) {
  const out: string[] = [];
  const err: string[] = [];
  const writeOut = process.stdout.write;
  const writeErr = process.stderr.write;
  process.stdout.write = ((chunk: string) => {
    out.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string) => {
    err.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    return { status: await run(), out: out.join(""), err: err.join("") };
  } finally {
    process.stdout.write = writeOut;
    process.stderr.write = writeErr;
  }
}

function stubs(verdicts: { preflight: string; canary: string }) {
  const seen: Array<{ step: string; config: Record<string, unknown> }> = [];
  const dependencies = {
    runPreflight: async (config: Record<string, unknown>) => {
      seen.push({ step: "preflight", config });
      return { verdict: verdicts.preflight, runId: config.runId };
    },
    runCanary: async (config: Record<string, unknown>) => {
      seen.push({ step: "canary", config });
      return { verdict: verdicts.canary, runId: config.runId };
    },
  } as unknown as Partial<CampaignDependencies>;
  return { seen, dependencies };
}

const BASE = ["--host", "opencode", "--artifact-root", "artifacts"];

describe("host-preflight", () => {
  test("runs the preflight, then the canary, on the selected host", async () => {
    const { seen, dependencies } = stubs({ preflight: "pass", canary: "pass" });
    const result = await captured(() =>
      hostPreflightMain(
        [...BASE, "--run-id", "r1", "--allow-paid"],
        dependencies,
      ),
    );
    expect(result.status).toBe(0);
    expect(seen.map(({ step }) => step)).toEqual(["preflight", "canary"]);
    const config = seen[0]?.config as {
      runId: string;
      artifactRoot: string;
      sourceWorktree: string;
      env: NodeJS.ProcessEnv;
    };
    expect(config.runId).toBe("r1");
    expect(config.artifactRoot).toBe(join(process.cwd(), "artifacts"));
    expect(config.sourceWorktree).toBe(process.cwd());
    // The resolved host is pinned for everything the checks launch.
    expect(config.env[SKILLOPT_HOST_ENV]).toBe("opencode");
    expect(
      result.out
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line).step),
    ).toEqual(["preflight", "canary"]);
  });

  test("a failing preflight stops before the paid canary", async () => {
    const { seen, dependencies } = stubs({
      preflight: "no-go",
      canary: "pass",
    });
    const result = await captured(() =>
      hostPreflightMain([...BASE, "--allow-paid"], dependencies),
    );
    expect(result.status).toBe(1);
    expect(seen.map(({ step }) => step)).toEqual(["preflight"]);
    expect(JSON.parse(result.out).runId).toStartWith("host-preflight-");
  });

  test("a failing canary exits nonzero", async () => {
    const { dependencies } = stubs({ preflight: "pass", canary: "no-go" });
    const result = await captured(() =>
      hostPreflightMain([...BASE, "--allow-paid"], dependencies),
    );
    expect(result.status).toBe(1);
  });

  test("--skip-canary needs no paid flag and makes no model call", async () => {
    const { seen, dependencies } = stubs({ preflight: "pass", canary: "pass" });
    const result = await captured(() =>
      hostPreflightMain([...BASE, "--skip-canary"], dependencies),
    );
    expect(result.status).toBe(0);
    expect(seen.map(({ step }) => step)).toEqual(["preflight"]);
    // A host with no canary of its own also ends after the preflight.
    const only = {
      runPreflight: dependencies.runPreflight,
    } as Partial<CampaignDependencies>;
    expect(
      (await captured(() => hostPreflightMain([...BASE, "--allow-paid"], only)))
        .status,
    ).toBe(0);
  });

  test("refuses before any work: unknown host, Codex, missing options, unpaid canary", async () => {
    const { seen, dependencies } = stubs({ preflight: "pass", canary: "pass" });
    const run = (...args: string[]) =>
      captured(() => hostPreflightMain(args, dependencies));
    const unknown = await run("--host", "bogus", "--artifact-root", "a");
    expect(unknown.status).toBe(2);
    expect(unknown.err).toContain("--host must be one of");
    const noArtifact = await run("--host", "opencode", "--allow-paid");
    expect(noArtifact.status).toBe(2);
    expect(noArtifact.err).toContain("--artifact-root is required");
    const unpaid = await run(...BASE);
    expect(unpaid.status).toBe(2);
    expect(unpaid.err).toContain("--allow-paid");
    expect(seen).toEqual([]);
    // Codex has no campaign preflight override: it keeps cli.ts preflight.
    const codex = await captured(() =>
      hostPreflightMain(["--host", "codex", "--artifact-root", "a"]),
    );
    expect(codex.status).toBe(2);
    expect(codex.err).toContain("cli.ts preflight");
  });

  test("takes the host from the environment and the default dependencies from the registry", async () => {
    process.env[SKILLOPT_HOST_ENV] = "opencode";
    process.env.KIBI_SKILLOPT_OPENCODE_EXECUTABLE = "/nonexistent/opencode";
    process.env.KIBI_SKILLOPT_TARGET_MODEL = "coder";
    process.env.KIBI_SKILLOPT_OPTIMIZER_MODEL = "coder";
    process.env.KIBI_SKILLOPT_MODEL_PRICING = JSON.stringify({
      coder: {
        inputPerMillionTokens: 0,
        cachedInputPerMillionTokens: 0,
        outputPerMillionTokens: 0,
      },
    });
    const artifactRoot = await mkdtemp(join(tmpdir(), "host-preflight-"));
    const result = await captured(() =>
      hostPreflightMain(["--artifact-root", artifactRoot, "--skip-canary"]),
    ).finally(() => rm(artifactRoot, { recursive: true, force: true }));
    // The repository under test is not clean enough or has no opencode:
    // either way the real OpenCode preflight ran and said no-go.
    expect(result.status).toBe(1);
    expect(JSON.parse(result.out)).toMatchObject({
      step: "preflight",
      verdict: "no-go",
      targetModel: "coder",
    });
  });
});
