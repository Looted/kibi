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
      "",
    ].join("\n"),
  );

  ws.git("add", "-A");

  const sync = ws.kibi(["sync", "--refresh-symbol-coordinates"]);
  expect(sync.status).toBe(0);

  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest).toContain("recorded_at: 2026-10-07T13:40:00.000Z\n");
  expect(manifest).toContain("recorded_at: 2026-10-07T11:40:00.000Z\n");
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
