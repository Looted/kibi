import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { Command } from "commander";
import { OperationError } from "../src/cli-errors.js";
import { registerProofCommand } from "../src/cli-register-proof.js";
import * as proveMod from "../src/commands/prove.js";
import * as inspectMod from "../src/proof/inspect.js";
import { isolateKibiEnv } from "./helpers/in-process-workspace.js";

const spies: Array<{ mockRestore: () => void }> = [];
const restores: Array<() => void> = [];

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const restore of restores.splice(0)) restore();
  if (process.exitCode === 1) process.exitCode = 0;
});

describe("cli-register-proof remaining runner listing", () => {
  test("prints each detected runner in human inspect output", async () => {
    restores.push(isolateKibiEnv());
    const inspectSpy = spyOn(
      inspectMod,
      "inspectProofEnvironment",
    ).mockReturnValue({
      languages: ["typescript"],
      buildSystems: ["bun"],
      detectedRunners: ["playwright", "vitest"],
      ciWorkflows: [],
      currentIntegration: "unit",
      currentIntegrations: [
        { id: "unit", producer: "command", command: ["bun", "test"] },
      ],
      recommendation: "none",
      missing: [],
      proposedIntegration: null,
      contractDefaults: null,
      integrationPlan: null,
      integrationPlanReason: "none",
    });
    spies.push(inspectSpy);
    const chunks: string[] = [];
    const writeSpy = spyOn(process.stdout, "write").mockImplementation(((
      chunk: string | Uint8Array,
    ) => {
      chunks.push(String(chunk));
      return true;
    }) as typeof process.stdout.write);
    spies.push(writeSpy);
    const program = new Command();
    program.exitOverride();
    registerProofCommand(program);
    await program.parseAsync(["proof", "inspect"], { from: "user" });
    const text = chunks.join("");
    expect(text).toContain("  ✓ playwright");
    expect(text).toContain("  ✓ vitest");
    // The configured integration names the command kibi prove runs.
    expect(text).toContain("Current integrations:");
    expect(text).toContain("  unit (command: bun test)");
  });
});

describe("cli-register-proof coded refusals", () => {
  async function runProve(thrown: unknown): Promise<unknown> {
    restores.push(isolateKibiEnv());
    spies.push(spyOn(proveMod, "proveCommand").mockRejectedValue(thrown));
    const program = new Command();
    program.exitOverride();
    registerProofCommand(program);
    return program
      .parseAsync(["prove", "--integration", " "], { from: "user" })
      .then(
        () => undefined,
        (error: unknown) => error,
      );
  }

  test("prints a coded refusal with its code and exits 1", async () => {
    const lines: string[] = [];
    spies.push(
      spyOn(console, "error").mockImplementation((line: unknown) => {
        lines.push(String(line));
      }),
    );
    const failure = await runProve(
      new OperationError("VALIDATION_FAILED", "prove: bad selector.", false),
    );
    expect(failure).toBeUndefined();
    expect(lines).toEqual(["Error [VALIDATION_FAILED]: prove: bad selector."]);
    expect(process.exitCode).toBe(1);
  });

  test("lets an error without a code through", async () => {
    const crash = new Error("boom");
    expect(await runProve(crash)).toBe(crash);
  });
});
