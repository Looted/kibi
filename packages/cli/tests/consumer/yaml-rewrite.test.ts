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

  // An edit of one entity leaves the timestamps it does not change as written.
  const authored = [
    "review_at: 2026-10-07T13:40:00+02:00",
    "shipped_at: 2026-10-07 09:15:00",
  ];
  const note = ".kb/facts/FACT-quota-note.md";
  ws.write(
    note,
    [
      "---",
      "id: FACT-quota-note",
      "title: Quota note",
      "status: active",
      "fact_kind: observation",
      ...authored,
      "---",
      "Quotas reset daily.",
      "",
    ].join("\n"),
  );
  ws.git("add", "-A");
  expect(ws.kibi(["sync"]).status).toBe(0);
  const upsert = ws.kibi(["upsert"], {
    input: {
      type: "fact",
      id: "FACT-quota-note",
      properties: { title: "Daily quota note" },
    },
  });
  expect(upsert.status).toBe(0);
  const edited = ws.read(note);
  expect(edited).toContain("title: Daily quota note\n");
  for (const line of authored) expect(edited).toContain(`${line}\n`);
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
