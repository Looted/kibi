import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * kibi migrate writes again the titles Kibi wrote badly, and the commit gate
 * takes that retitle of a firm rule without an approval while it still
 * refuses a hand-written one.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const STATEMENT =
  "The export job must write one report file for each tenant of the workspace, which the nightly run then uploads to the shared archive.";
const TITLE =
  "The export job must write one report file for each tenant of the workspace";
const CUT = "The export job must write one report file for each tenant of the…";
const CLAIM = "A login is retried at most three times.";
const FACT = ".kb/facts/FACT-retry.md";

function succeed(ws: ConsumerWorkspace, operation: string, input: Json) {
  const result = ws.json([operation], input) as {
    status: string;
    data: Json;
    error?: Json;
  };
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result.data;
}

function retitle(ws: ConsumerWorkspace, file: string, title: string): void {
  ws.write(file, ws.read(file).replace(/^title:.*$/m, `title: "${title}"`));
}

/** A committed firm requirement with a cut title and a key-shaped fact. */
function seed(ws: ConsumerWorkspace): string {
  ws.write("src/export.ts", "export function exportReport(): void {}\n");
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "fixture");
  ws.sync();
  const id = String(
    succeed(ws, "record", {
      statement: STATEMENT,
      why: "Auditors ask for the figures of one tenant at a time.",
      saidBy: "user",
      quote: "one report file for each tenant",
      code: [{ file: "src/export.ts", symbol: "exportReport" }],
    }).id,
  );
  succeed(ws, "upsert", {
    type: "fact",
    id: "FACT-retry",
    properties: {
      title: "Login Retry Max = 3",
      status: "active",
      fact_kind: "observation",
      claim_text: CLAIM,
    },
    document: {
      body: "Seen while the login flow was read for the retry review, and kept as a note.\n",
    },
  });
  const file = `.kb/requirements/${id}.md`;
  retitle(ws, file, CUT);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "knowledge with bad titles");
  ws.sync();
  return file;
}

const titleOf = (ws: ConsumerWorkspace, file: string) =>
  /^title: (.*)$/m.exec(ws.read(file))?.[1]?.replace(/^["']|["']$/g, "");

describe("kibi migrate retitles", () => {
  test("a cut requirement title and a key-shaped fact title are derived again, changing only those lines", () => {
    const ws = createConsumerWorkspace("kibi-retitle-");
    workspace = ws;
    const file = seed(ws);
    const before = { req: ws.read(file), fact: ws.read(FACT) };

    const dry = ws.kibi(["migrate", "--dry-run"]);
    expect(dry.stdout).toContain(
      "dry run: would retitle 1 requirement(s) whose title was cut with an ellipsis, from their unchanged statements, and 1 fact(s)",
    );
    expect(ws.read(file)).toBe(before.req);

    const applied = ws.kibi(["migrate", "--yes"]);
    expect(applied.status, applied.stderr).toBe(0);
    expect(applied.stdout).toContain("Retitled 1 requirement(s)");
    expect(titleOf(ws, file)).toBe(TITLE);
    expect(titleOf(ws, FACT)).toBe("A login is retried at most three times");
    const rest = (text: string) => text.replace(/^title:.*$/m, "");
    expect(rest(ws.read(file))).toBe(rest(before.req));
    expect(rest(ws.read(FACT))).toBe(rest(before.fact));

    expect(ws.kibi(["migrate", "--yes"]).stdout).not.toContain("Retitled");
  }, 300_000);

  test("the commit gate takes Kibi's retitle of a firm rule and refuses a hand-written one", () => {
    const ws = createConsumerWorkspace("kibi-retitle-gate-");
    workspace = ws;
    const file = seed(ws);
    expect(ws.kibi(["migrate", "--yes"]).status).toBe(0);
    ws.git("add", "-A");

    const migrated = ws.kibi(["check", "--staged"]);
    expect(migrated.status, `${migrated.stdout}\n${migrated.stderr}`).toBe(0);
    const full = ws.kibi(["check", "--rules", "decision-firm-edited"]);
    expect(full.status, full.stdout).toBe(0);

    retitle(ws, file, "Exports are optional");
    ws.git("add", "-A");
    const edited = ws.kibi(["check", "--staged"]);
    expect(edited.status).toBe(1);
    expect(edited.stdout).toContain(
      "a firm decision's title changed without citing new human words",
    );
  }, 300_000);
});

describe("the commit gate on titles", () => {
  test("refuses a new cut requirement title and key-shaped fact title, and takes them once migrated", () => {
    const ws = createConsumerWorkspace("kibi-title-gate-");
    workspace = ws;
    const file = seed(ws);
    // What is committed already is left alone.
    ws.write("notes.txt", "Release notes are kept by hand.\n");
    ws.git("add", "-A");
    const untouched = ws.kibi(["check", "--staged"]);
    expect(untouched.status, untouched.stdout).toBe(0);

    ws.write(
      ".kb/facts/FACT-delay.md",
      ws
        .read(FACT)
        .replaceAll("FACT-retry", "FACT-delay")
        .replace(/^title:.*$/m, 'title: "Login Retry Delay = 5"'),
    );
    ws.git("add", "-A");
    const added = ws.kibi(["check", "--staged"]);
    expect(added.status).toBe(1);
    expect(added.stdout).toContain(
      'FACT-delay (.kb/facts/FACT-delay.md): the fact title names a key or a clause number ("Login Retry Delay = 5")',
    );
    expect(added.stdout).not.toContain("FACT-retry (");

    retitle(ws, file, "The export job must write one…");
    ws.git("add", "-A");
    expect(ws.kibi(["check", "--staged"]).stdout).toContain(
      "the requirement title is cut off",
    );

    expect(ws.kibi(["migrate", "--yes"]).status).toBe(0);
    ws.git("add", "-A");
    const migrated = ws.kibi(["check", "--staged"]);
    expect(migrated.status, migrated.stdout).toBe(0);
  }, 300_000);
});
