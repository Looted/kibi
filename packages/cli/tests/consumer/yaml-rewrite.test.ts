import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Kibi rewrites authored YAML that people and other tools also read, so a
 * rewrite must not turn a UTC timestamp into a local one, and a front matter
 * line that lost its key must not pass as a field.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

test("a coordinate refresh writes unquoted timestamps back as UTC with a Z", () => {
  const ws = createConsumerWorkspace("kibi-yaml-rewrite-");
  workspace = ws;
  ws.write("src/quota.ts", "export function checkQuota(): void {}\n");
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-zulu",
      "    title: checkQuota",
      "    sourceFile: src/quota.ts",
      "    origin:",
      "      kind: agent",
      "      recorded_at: 2026-10-07T13:40:00.000Z",
      "  - id: SYM-offset",
      "    title: checkQuota",
      "    sourceFile: src/quota.ts",
      "    origin:",
      "      kind: agent",
      "      recorded_at: 2026-10-07T13:40:00+02:00",
      "  - id: SYM-zoneless",
      "    title: checkQuota",
      "    sourceFile: src/quota.ts",
      "    origin:",
      "      kind: agent",
      "      recorded_at: 2026-10-07 09:15:00",
      "",
    ].join("\n"),
  );

  ws.git("add", "-A");

  const sync = ws.kibi(["sync", "--refresh-symbol-coordinates"]);
  expect(sync.status).toBe(0);

  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest).toContain("recorded_at: 2026-10-07T13:40:00.000Z\n");
  expect(manifest).toContain("recorded_at: 2026-10-07T11:40:00.000Z\n");
  expect(manifest).toContain("recorded_at: 2026-10-07T09:15:00.000Z\n");
  // No timestamp is left without the Z designator.
  for (const [, written] of manifest.matchAll(/recorded_at: (.*)/g)) {
    expect(written).toEndWith("Z");
  }
});

test("an upsert writes sent timestamps in UTC and keeps the ones it does not change", () => {
  const ws = createConsumerWorkspace("kibi-yaml-upsert-timestamps-");
  workspace = ws;
  const note = ".kb/facts/FACT-quota-note.md";
  ws.write(
    note,
    [
      "---",
      "id: FACT-quota-note",
      "title: Quota note",
      "status: active",
      "fact_kind: observation",
      "valid_from: 2026-10-07T13:40:00+02:00",
      "origin:",
      "  kind: agent",
      "  recorded_at: 2026-10-07 09:15:00",
      "---",
      "Quotas reset daily.",
      "",
    ].join("\n"),
  );
  ws.write("src/quota.ts", "export function checkQuota(): void {}\n");
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-quota",
      "    title: checkQuota",
      "    sourceFile: src/quota.ts",
      "    origin:",
      "      kind: agent",
      "      recorded_at: 2026-10-07 09:15:00",
      "",
    ].join("\n"),
  );
  ws.git("add", "-A");
  expect(ws.kibi(["sync"]).status).toBe(0);

  const upsert = (
    input: NonNullable<Parameters<typeof ws.kibi>[1]>["input"],
  ) => {
    const result = ws.kibi(["upsert"], { input });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  };
  const stored = (id: string) => {
    const result = ws.kibi(["query"], { input: { id } });
    expect(result.status).toBe(0);
    return result.stdout;
  };

  // A title change leaves every timestamp as written.
  upsert({
    type: "fact",
    id: "FACT-quota-note",
    properties: { title: "Daily quota note" },
  });
  let edited = ws.read(note);
  expect(edited).toContain("title: Daily quota note\n");
  expect(edited).toContain("valid_from: 2026-10-07T13:40:00+02:00\n");
  expect(edited).toContain("  recorded_at: 2026-10-07 09:15:00\n");

  // So does a change of the key next to a nested timestamp.
  upsert({
    type: "fact",
    id: "FACT-quota-note",
    properties: {
      origin: {
        kind: "agent",
        ref: "quota ticket",
        recorded_at: "2026-10-07T09:15:00.000Z",
      },
    },
  });
  edited = ws.read(note);
  expect(edited).toContain("ref: quota ticket\n");
  expect(edited).toContain("  recorded_at: 2026-10-07 09:15:00\n");

  // So does a new tag on a symbol entry.
  upsert({ type: "symbol", id: "SYM-quota", properties: { tags: ["quota"] } });
  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest).toContain("- quota\n");
  expect(manifest).toContain("recorded_at: 2026-10-07 09:15:00\n");

  // Timestamps sent with an offset or no zone are written in UTC with a Z.
  const sent = {
    valid_from: "2026-10-07T13:40:00+02:00",
    valid_to: "2026-11-07 09:15:00",
    origin: { kind: "agent", recorded_at: "2026-10-07T13:40:00+0200" },
  };
  upsert({
    type: "fact",
    id: "FACT-quota-window",
    properties: {
      title: "Window of 2026-10-07T13:40:00+02:00",
      status: "active",
      fact_kind: "observation",
      ...sent,
    },
  });
  const created = ws.read(".kb/facts/FACT-quota-window.md");
  expect(created).toContain("2026-10-07T11:40:00.000Z");
  expect(created).toContain("2026-11-07T09:15:00.000Z");
  expect(created).not.toContain("+0200");
  // Text that only looks like a timestamp stays as sent.
  expect(created).toContain("Window of 2026-10-07T13:40:00+02:00");
  const window = stored("FACT-quota-window");
  expect(window).toContain("2026-10-07T11:40:00.000Z");
  expect(window).toContain("2026-11-07T09:15:00.000Z");
  expect(window).not.toContain("+0200");

  upsert({
    type: "symbol",
    id: "SYM-quota-limit",
    properties: {
      title: "checkQuota",
      status: "active",
      sourceFile: "src/quota.ts",
      origin: sent.origin,
    },
  });
  expect(ws.read(".kb/symbols.yaml")).toContain("2026-10-07T11:40:00.000Z");
  expect(ws.read(".kb/symbols.yaml")).not.toContain("+0200");
  expect(stored("SYM-quota-limit")).toContain("2026-10-07T11:40:00.000Z");
});

test("sync refuses a front matter line that lost its key", () => {
  const ws = createConsumerWorkspace("kibi-yaml-empty-key-");
  workspace = ws;
  ws.write(
    ".kb/requirements/REQ-keyless.md",
    "---\nid: REQ-keyless\ntitle: Keyless line\nstatus: open\n: stray\n---\n",
  );

  ws.git("add", "-A");

  const sync = ws.kibi(["sync"]);

  const output = `${sync.stdout}${sync.stderr}`;
  expect(output).toContain("SOURCE_EXTRACTION_FAILED");
  expect(output).toContain("incomplete explicit mapping pair");
  expect(ws.kibi(["check"]).status).not.toBe(0);
});

test("sync reads the empty key that an upsert wrote", () => {
  const ws = createConsumerWorkspace("kibi-yaml-quoted-empty-key-");
  workspace = ws;
  const upsert = ws.kibi(["upsert"], {
    input: {
      type: "fact",
      id: "FACT-ps",
      properties: {
        title: "ps",
        status: "active",
        fact_kind: "predicate_schema",
        predicate_name: "p",
        predicate_namespace: "app",
        predicate_arity: 1,
        argument_names: ["unit"],
        argument_types: ["string"],
        argument_constants: { unit: ["none"] },
        argument_aliases: { unit: { "": "none" } },
      },
    },
  });
  expect(upsert.stderr).toBe("");
  expect(upsert.status).toBe(0);

  const sync = ws.kibi(["sync"]);
  expect(sync.stderr).toBe("");
  expect(sync.status).toBe(0);
});
