import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  checkCertificatesCommand,
  renderVerification,
  writeCertificates,
} from "../../src/commands/check-certificates.js";
import * as cliRuntime from "../../src/runtime/cli-runtime.js";
import {
  createTempDir,
  removeTempDir,
} from "../helpers/in-process-workspace.js";

const roots: string[] = [];

afterEach(() => {
  mock.restore();
  for (const root of roots.splice(0)) removeTempDir(root);
});

type Outcome = { status: string; result?: unknown; error?: unknown };

function fakeRuntime(context: Record<string, unknown>): Outcome[] {
  const closed: Outcome[] = [];
  spyOn(cliRuntime, "createCliRuntime").mockImplementation(
    () =>
      ({
        open: async () => context,
        close: async (_context: unknown, outcome: Outcome) => {
          closed.push(outcome);
        },
      }) as never,
  );
  return closed;
}

function bundle(): string {
  const root = createTempDir("kibi-certificates-");
  roots.push(root);
  const file = path.join(root, "bundle.json");
  writeFileSync(file, "{}");
  return file;
}

const report = {
  version: "kibi.certificate-check.v1",
  status: "verified",
  certificates: 1,
  verified: 1,
  rejected: [],
  theorems: [],
  notCovered: [],
} as const;

/** A runtime whose engine answers every command with `payload`. */
function engineRuntime(payload: unknown, extra: object = {}) {
  const commands: unknown[] = [];
  const closed = fakeRuntime({
    engine: {
      execute: async (command: unknown) => {
        commands.push(command);
        return {
          success: true,
          bindings: { JsonString: JSON.stringify(JSON.stringify(payload)) },
          ...extra,
        };
      },
    },
  });
  return { commands, closed };
}

function capture(): string[] {
  const out: string[] = [];
  spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
    out.push(String(chunk));
    return true;
  });
  return out;
}

describe("checkCertificatesCommand", () => {
  test("prints the JSON report and closes the engine successfully", async () => {
    const { commands, closed } = engineRuntime(report);
    const out = capture();
    const file = bundle();
    const result = await checkCertificatesCommand({
      certificates: file,
      json: true,
    });
    mock.restore();
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(out.join("")).toBe(`${JSON.stringify(report, null, 2)}\n`);
    expect(commands).toStrictEqual([
      {
        version: 1,
        kind: "certificates",
        action: "verify",
        bundle: readFileSync(file, "utf8"),
      },
    ]);
    expect(closed).toStrictEqual([{ status: "success", result: 0 }]);
  });

  test("prints the text report", async () => {
    engineRuntime(report);
    const out = capture();
    await checkCertificatesCommand({ certificates: bundle() });
    mock.restore();
    expect(out.join("")).toBe("Kibi certificates: all 1 re-verified\n\n");
  });

  test("says why the engine could not verify", async () => {
    fakeRuntime({
      engine: {
        execute: async () => ({ success: false, bindings: {}, error: "boom" }),
      },
    });
    await expect(
      checkCertificatesCommand({ certificates: bundle() }),
    ).rejects.toThrow("Certificate verification query failed: boom");
  });

  test("fails and closes with an error without an engine", async () => {
    const closed = fakeRuntime({});
    await expect(
      checkCertificatesCommand({ certificates: bundle() }),
    ).rejects.toThrow("check: the Kibi engine is not available");
    expect(closed).toStrictEqual([{ status: "error", error: 1 }]);
  });
});

describe("writeCertificates", () => {
  test("writes the bundle the engine answers to the resolved path", async () => {
    const { commands } = engineRuntime(
      { certificates: 2 },
      { bundle: '{"certificates":[]}\n' },
    );
    const target = path.join(path.dirname(bundle()), "o'k.json");
    expect(await writeCertificates(target)).toStrictEqual({
      path: target,
      certificates: 2,
    });
    expect(readFileSync(target, "utf8")).toBe('{"certificates":[]}\n');
    expect(commands).toStrictEqual([
      { version: 1, kind: "certificates", action: "write" },
    ]);
  });
});

describe("renderVerification predicate groups", () => {
  test("uses the predicate key when a group has no args", () => {
    const text = renderVerification({
      ...report,
      theorems: [
        {
          theorem: "predicates_consistent",
          verdict: "disproved",
          groups: 1,
          models: 0,
          contradictions: [
            { namespace: "dom", name: "owns", key: ["alice", "x"] },
            { namespace: "dom", name: "bare" },
          ],
        },
      ],
    });
    expect(text).toContain("    contradiction: dom:owns(alice, x)\n");
    expect(text).toContain("    contradiction: dom:bare()\n");
  });
});
