import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * What `planned: true` lets through and what promotes a pending symbol,
 * driven through the built `kibi` binary.
 */

let ws: ConsumerWorkspace;

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-planned-link-");
  ws.write("src/service.ts", "export class Service {\n  handle() {}\n}\n");
  ws.write(
    "src/pair.ts",
    "export class Inbound {\n  accept() {}\n}\nexport class Outbound {\n  accept() {}\n}\n",
  );
  ws.write("src/notes.txt", "Later we write shipParcel.\n");
  ws.write("src/folder/keep.ts", "export const keep = 1;\n");
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "seed");
  ws.sync();
}, 300_000);

afterAll(() => ws?.cleanup());

type Result = {
  status: string;
  data: Json;
  diagnostics?: { message?: string }[];
  error?: { message?: string };
  nextActions?: { operation: string; input: Json }[];
};

function upsert(id: string, sourceFile: string, symbol: string): Result {
  return ws.json(["upsert"], {
    type: "req",
    id,
    properties: {
      title: `${id} is planned`,
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
    },
    document: { body: "Tombstones for deleted documents.\n" },
    why: "Readers must tell a deleted document from one that never existed.",
    implementedBy: [{ sourceFile, symbol, planned: true }],
  }) as Result;
}

function record(code: Json): Result {
  return ws.json(["record"], {
    statement: "Parcels must be shipped.",
    why: "A held parcel is a lost sale.",
    saidBy: "agent",
    code: [code],
  }) as Result;
}

/** The `.kb/symbols.yaml` record with this title. */
function symbolRecord(title: string): string {
  const found = ws
    .read(".kb/symbols.yaml")
    .split(/^ {2}- id: /m)
    .filter((block) => block.includes(`title: ${title}\n`));
  expect(found, title).toHaveLength(1);
  return found[0] as string;
}

describe("a planned implementedBy entry", () => {
  test("is refused for what the file already shows or no extractor can read", () => {
    const refusals = [
      ["src/pair.ts", "accept", "names 2 declarations"],
      ["src/service.ts", "Service", "is a coarse link"],
      ["src/folder", "keep", "cannot be read"],
      ["src/notes.txt", "shipParcel", "resolves to no declaration"],
      ["src/later.txt", "shipParcel", "no symbol extractor reads"],
      [".kb/later.ts", "shipParcel", "inside .kb/"],
    ] as const;
    for (const [sourceFile, symbol, reason] of refusals) {
      const refused = upsert("REQ-refused", sourceFile, symbol);
      expect(refused.status, sourceFile).toBe("error");
      expect(refused.error?.message, sourceFile).toContain(reason);
      expect(refused.nextActions?.[0]?.input, sourceFile).toMatchObject({
        implementedBy: [{ planned: true }],
      });
    }
  }, 300_000);

  test("stays planned in the retry kb_record offers", () => {
    const retries = [
      [
        { file: "src/service.ts", symbol: "Service", planned: true },
        {
          file: "src/service.ts",
          symbol: "<one of Service.handle>",
          planned: true,
        },
      ],
      [
        { file: "src/later.ts", planned: true },
        {
          file: "src/later.ts",
          symbol: "<the declaration you will write>",
          planned: true,
        },
      ],
      [
        { file: "src/later.txt", symbol: "shipParcel", planned: true },
        {
          file: "<a source file a symbol extractor reads>",
          symbol: "<a declaration in that file that implements it>",
          planned: true,
        },
      ],
    ] as const;
    for (const [sent, offered] of retries) {
      const refused = record({ ...sent });
      expect(refused.status, sent.file).toBe("error");
      expect(refused.error?.message).not.toContain("planned = true");
      expect(refused.nextActions?.[0]).toMatchObject({
        operation: "kb_record",
        input: { code: [{ ...offered }] },
      });
    }
  }, 300_000);

  test("is promoted only when the extractor resolves its name to a declaration", () => {
    const written = upsert("REQ-stop", "src/service.ts", "Service.stop");
    expect(written.status, JSON.stringify(written.error)).toBe("success");
    const warnings = JSON.stringify(written);
    expect(warnings).toContain(
      "run kibi sync --refresh-symbol-coordinates, which makes it active",
    );
    expect(warnings).not.toContain("granularity_reason for a file-level link");
    expect(upsert("REQ-route", "src/route.ts", "openRoute").status).toBe(
      "success",
    );
    // Pending records written by hand: a name only the file's text holds, and
    // a name two declarations share.
    for (const [id, title, sourceFile] of [
      ["SYM-notes-ship-parcel", "shipParcel", "src/notes.txt"],
      ["SYM-pair-accept", "accept", "src/pair.ts"],
    ] as const) {
      const byHand = ws.json(["upsert"], {
        type: "symbol",
        id,
        properties: { title, status: "pending", sourceFile },
      }) as Result;
      expect(byHand.status, JSON.stringify(byHand.error)).toBe("success");
    }

    // The name appears in the code as a comment only.
    ws.write("src/route.ts", "// openRoute comes next.\n");
    ws.git("add", "-A");
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    for (const title of ["Service.stop", "openRoute", "shipParcel", "accept"])
      expect(symbolRecord(title)).toContain("status: pending");

    ws.write(
      "src/service.ts",
      "export class Service {\n  handle() {}\n  stop() {}\n}\n",
    );
    ws.write("src/route.ts", "export function openRoute() {}\n");
    ws.git("add", "-A");
    ws.sync();
    // A plain sync never rewrites the manifest.
    expect(symbolRecord("openRoute")).toContain("status: pending");
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    expect(symbolRecord("Service.stop")).toContain("status: active");
    expect(symbolRecord("openRoute")).toContain("status: active");
    expect(symbolRecord("shipParcel")).toContain("status: pending");
    expect(symbolRecord("accept")).toContain("status: pending");
  }, 300_000);

  test("waits again for a declaration that left the file, through upsert and record", () => {
    ws.write(
      "src/inbox.ts",
      "export function sortMail() {}\nexport function fileMail() {}\nexport class Tray {\n  empty() {}\n}\n",
    );
    for (const [id, symbol] of [
      ["REQ-sort", "sortMail"],
      ["REQ-file", "fileMail"],
    ] as const) {
      const linked = ws.json(["upsert"], {
        type: "req",
        id,
        properties: {
          title: `${id} is written`,
          status: "open",
          origin: { kind: "agent", ref: "Team chat" },
        },
        document: { body: "Tombstones for deleted documents.\n" },
        why: "Mail that is not sorted is lost.",
        implementedBy: [{ sourceFile: "src/inbox.ts", symbol }],
      }) as Result;
      expect(linked.status, JSON.stringify(linked.error)).toBe("success");
      expect(symbolRecord(symbol)).toContain("status: active");
    }

    // Both functions are removed from the working tree.
    ws.write("src/inbox.ts", "export class Tray {\n  empty() {}\n}\n");

    // A name the file holds as a coarse class stays refused, with its retry.
    const coarse = upsert("REQ-tray", "src/inbox.ts", "Tray");
    expect(coarse.status).toBe("error");
    expect(coarse.error?.message).toContain("is a coarse link");
    expect(coarse.nextActions?.[0]?.input).toMatchObject({
      implementedBy: [{ symbol: "<one of Tray.empty>", planned: true }],
    });

    const upserted = upsert("REQ-sort-again", "src/inbox.ts", "sortMail");
    expect(upserted.status, JSON.stringify(upserted.error)).toBe("success");
    expect(upserted.data.implementedBy).toMatchObject([
      { created: false, pending: true },
    ]);
    const recorded = record({
      file: "src/inbox.ts",
      symbol: "fileMail",
      planned: true,
    });
    expect(recorded.status, JSON.stringify(recorded.error)).toBe("success");
    for (const title of ["sortMail", "fileMail"])
      expect(symbolRecord(title)).toContain("status: pending");

    ws.git("add", "-A");
    const blocked = ws.kibi(["check", "--staged"]);
    expect(blocked.status).toBe(1);

    ws.write(
      "src/inbox.ts",
      "export function sortMail() {}\nexport function fileMail() {}\n",
    );
    ws.text(["sync", "--refresh-symbol-coordinates"]);
    for (const title of ["sortMail", "fileMail"])
      expect(symbolRecord(title)).toContain("status: active");
  }, 300_000);
});
