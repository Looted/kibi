import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A planned implementedBy entry, driven through the built `kibi` binary: the
 * write is refused without `planned`, recorded as a pending symbol with it,
 * held by `kibi check --staged` until the declaration exists and
 * `kibi sync --refresh-symbol-coordinates` promotes it.
 */

let ws: ConsumerWorkspace;

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-pending-link-");
  ws.write("src/intake.ts", "export function acceptMail() {}\n");
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "seed");
  ws.sync();
}, 300_000);

afterAll(() => ws?.cleanup());

type Result = {
  status: string;
  data: Json;
  error?: { message?: string };
};

function requirement(planned: boolean): Json {
  return {
    type: "req",
    id: "REQ-tombstones",
    properties: {
      title: "Deleted documents are tombstoned",
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
    },
    document: { body: "Tombstones for deleted documents.\n" },
    why: "Readers must tell a deleted document from one that never existed.",
    implementedBy: [
      {
        sourceFile: "src/routes.ts",
        symbol: "setupDeletedRoute",
        ...(planned ? { planned: true } : {}),
      },
    ],
  };
}

function stagedCheck(): { status: number | null; output: string } {
  ws.stage();
  ws.git("add", "-A");
  const run = ws.kibi(["check", "--staged"]);
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}

describe("a planned link written before its code", () => {
  test("is refused without planned, then held by the staged check until the code is synced", () => {
    const refused = ws.json(["upsert"], requirement(false)) as Result;
    expect(refused.status).toBe("error");
    expect(refused.error?.message).toContain("cannot be read");

    const written = ws.json(["upsert"], requirement(true)) as Result;
    expect(written.status, JSON.stringify(written.error)).toBe("success");
    expect(ws.read(".kb/symbols.yaml")).toContain("status: pending");

    const blocked = stagedCheck();
    expect(blocked.status).toBe(1);
    expect(blocked.output).toContain("pending_symbol_unresolved");

    ws.write(
      "src/routes.ts",
      "export function setupDeletedRoute() {\n  return 410;\n}\n",
    );
    ws.git("add", "-A");
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    expect(ws.read(".kb/symbols.yaml")).not.toContain("status: pending");
    expect(stagedCheck().output).not.toContain("pending_symbol_unresolved");
  }, 300_000);

  test("names what can be linked when the planned name is written as a class", () => {
    const written = ws.json(["upsert"], {
      ...requirement(true),
      id: "REQ-service",
      implementedBy: [
        { sourceFile: "src/service.ts", symbol: "Svc", planned: true },
      ],
    }) as Result;
    expect(written.status, JSON.stringify(written.error)).toBe("success");
    ws.write(
      "src/service.ts",
      "export class Svc {\n  run() {}\n  stop() {}\n}\n",
    );
    ws.git("add", "-A");
    ws.text(["sync", "--refresh-symbol-coordinates"]);

    const blocked = stagedCheck();
    expect(blocked.status).toBe(1);
    expect(blocked.output).toContain(
      "declares Svc only as a coarse declaration",
    );
    expect(blocked.output).toContain("Svc.run, Svc.stop");

    // Re-pointing the record as the diagnostic says lets the refresh promote it.
    const repointed = ws.json(["upsert"], {
      type: "symbol",
      id: "SYM-service-svc",
      properties: { title: "Svc.run", status: "pending" },
    }) as Result;
    expect(repointed.status, JSON.stringify(repointed.error)).toBe("success");
    ws.git("add", "-A");
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    expect(ws.read(".kb/symbols.yaml")).not.toContain("status: pending");
    expect(stagedCheck().output).not.toContain("pending_symbol_unresolved");
  }, 300_000);

  test("keeps a planned link out of the legacy-link pass and the granularity gate", () => {
    const manifest = () => ws.read(".kb/symbols.yaml");
    const entry = () =>
      manifest()
        .split(/^\s*- id: /m)
        .find((block) => block.includes("title: notYet")) ?? "";
    ws.write("src/mail.ts", "export function acceptMail() {}\n");
    ws.git("add", "-A");
    const written = ws.json(["upsert"], {
      ...requirement(true),
      id: "REQ-not-yet",
      implementedBy: [
        { sourceFile: "src/mail.ts", symbol: "notYet", planned: true },
      ],
    }) as Result;
    expect(written.status, JSON.stringify(written.error)).toBe("success");

    const planned = stagedCheck();
    expect(planned.status).toBe(1);
    // Every finding that names the pending symbol is the pending one.
    expect(
      planned.output
        .split("\n")
        .filter((line) => /^\[.*SYM-mail-not-yet/.test(line)),
    ).toEqual([
      expect.stringMatching(/^\[ERROR pending_symbol_unresolved\]/),
    ]);
    const full = ws.kibi(["check", "--rules", "symbol-granularity"]);
    expect(`${full.stdout}${full.stderr}`).not.toContain("notYet");
    ws.git("commit", "-q", "--no-verify", "-m", "planned");

    ws.text(["migrate", "--yes"]);
    expect(entry()).toContain("status: pending");
    expect(entry()).not.toContain("granularity_reason");

    ws.write(
      "src/mail.ts",
      "export function acceptMail() {}\nexport function notYet() {\n  return 1;\n}\n",
    );
    ws.git("add", "-A");
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    expect(entry()).toContain("status: active");

    ws.write(
      "src/mail.ts",
      "export function acceptMail() {}\nexport function renamed() {\n  return 1;\n}\n",
    );
    const renamed = stagedCheck();
    expect(renamed.status).toBe(1);
    expect(renamed.output).toContain("symbol_granularity_violation");
    expect(renamed.output).toContain("names 'notYet'");
  }, 300_000);
});
