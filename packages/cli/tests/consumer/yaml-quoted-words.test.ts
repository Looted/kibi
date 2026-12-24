import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A symbol upsert edits symbols.yaml in place, so the words it writes there
 * must be quoted as a rewritten file quotes them, and nothing else may change.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const AUTHORED = [
  "symbols:",
  "  - id: SYM-a",
  "    title: alpha",
  "    tags:",
  "      - off",
  "      - 1:30",
  "",
].join("\n");

test("a symbol upsert quotes the words it writes and leaves other entries alone", () => {
  const ws = createConsumerWorkspace("kibi-yaml-quoted-words-");
  workspace = ws;
  ws.write(".kb/symbols.yaml", `${AUTHORED}  - id: SYM-b\n    title: beta\n`);
  ws.stage();

  for (const id of ["SYM-b", "SYM-c"]) {
    const upsert = ws.kibi(["upsert"], {
      input: {
        type: "symbol",
        id,
        properties: { title: "on", status: "active", tags: ["on", "12:30"] },
      },
    });
    expect(upsert.stderr).toBe("");
    expect(upsert.status).toBe(0);
  }

  const manifest = ws.read(".kb/symbols.yaml");
  expect(manifest.startsWith(AUTHORED)).toBe(true);
  const written = manifest.slice(AUTHORED.length);
  expect(written.match(/title: 'on'/g)).toHaveLength(2);
  expect(written.match(/- 'on'/g)).toHaveLength(2);
  expect(written.match(/- '12:30'/g)).toHaveLength(2);
});
