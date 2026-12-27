import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { firmStatementLines } from "@getkibi/agent-core/decision-guard";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A requirement recorded after the code it describes was never checked
 * against that code. Kibi says so wherever it shows the requirement or
 * reports a conflict with it, naming the commit that gave the code its
 * current behaviour and that commit's subject.
 */

const STATEMENT = "A document file must be served inline to the browser.";
const SUBJECT = "fix(files): serve documents as attachments to stop XSS";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;

let workspace: ConsumerWorkspace;
let commit: string;

function commitAll(message: string): void {
  workspace.git("add", "-A");
  workspace.git(
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-q",
    "-m",
    message,
  );
}

function data(route: string, input: Json): Json {
  const result = workspace.json([route], input) as {
    status: string;
    data: Json;
    error?: unknown;
  };
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result.data;
}

function record(statement: string): Json {
  return data("record", {
    statement,
    why: "Reason not stated",
    saidBy: "user",
    quote: statement,
    code: [{ file: "src/serve.ts", symbol: "serveDocument" }],
  });
}

let id: string;

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-code-predates-record-");
  workspace.write("src/serve.ts", SERVE("inline"));
  commitAll("feat(files): serve documents inline");
  workspace.write("src/serve.ts", SERVE("attachment"));
  commitAll(SUBJECT);
  commit = workspace.git("rev-parse", "--short", "HEAD").trim();
  workspace.sync();
  id = record(STATEMENT).id as string;
}, 300_000);

afterAll(() => workspace?.cleanup());

describe("a firm requirement recorded after its code", () => {
  test("the edit note names the code's commit while the record is uncommitted", () => {
    const note = firmStatementLines(workspace.root, [id], "src/serve.ts").join(
      "\n",
    );
    expect(note).toContain(`${id} is not committed yet`);
    expect(note).toContain(`${commit} "${SUBJECT}"`);
  });

  test("kb_search and kb_query say the record was not checked against that code", () => {
    commitAll("docs(kb): record the inline rule");
    workspace.sync();

    const found = data("search", { query: "document file served inline" });
    const governing = (found.answer as { governing: Json[] }).governing.find(
      (row) => row.id === id,
    ) as Json;
    expect(governing.codeNote).toContain(`${commit} "${SUBJECT}"`);
    expect(governing.codeNote).toContain("not doubt");
    expect(governing.doubt).toBeUndefined();

    const queried = data("query", { type: "req", id });
    const [entity] = queried.entities as Json[];
    expect(entity?.codeNote).toContain(`${commit} "${SUBJECT}"`);
    expect(entity?.doubt).toBeUndefined();
  }, 300_000);

  test("kb_search reads the default branch only from a valid origin/HEAD", () => {
    const stale = workspace.git("rev-parse", `${commit}~1`).trim();
    const merged = workspace.git("rev-parse", "HEAD").trim();
    const ref = (branch: string) => `refs/remotes/origin/${branch}`;
    const point = (branch: string, at: string) =>
      workspace.git("update-ref", ref(branch), at);
    const head = (branch: string) =>
      workspace.git("symbolic-ref", ref("HEAD"), ref(branch));
    const note = () => {
      const found = data("search", { query: "document file served inline" });
      const { governing } = found.answer as { governing: Json[] };
      return governing.find((row) => row.id === id)?.codeNote;
    };
    const cited = `${commit} "${SUBJECT}"`;

    // No remote at all.
    expect(workspace.git("for-each-ref", "refs/remotes").trim()).toBe("");
    expect(note()).toContain(cited);
    // A stale master and no origin/HEAD.
    point("master", stale);
    expect(note()).toContain(cited);
    // origin/HEAD naming a branch that is gone, beside a main.
    point("main", stale);
    head("gone");
    expect(note()).toContain(cited);
    // A valid origin/HEAD is the default branch.
    head("main");
    expect(note()).toBeUndefined();
    point("develop", merged);
    head("develop");
    expect(note()).toContain(cited);

    for (const branch of ["HEAD", "main", "master", "develop"])
      workspace.git("update-ref", "--no-deref", "-d", ref(branch));
  }, 300_000);

  test("a later write on the same code warns that no-conflict compares records only", () => {
    const written = record(
      "A document file served inline must keep its filename.",
    );
    const warnings = JSON.stringify(written.written);
    expect(warnings).toContain(
      "A no-conflict outcome compares records, not code",
    );
    expect(warnings).toContain(`${commit} \\"${SUBJECT}\\"`);
    expect(warnings).toContain(id);
  }, 300_000);

  test("a signoff question that conflicts with it names the commit", () => {
    workspace.write(
      "questions.json",
      JSON.stringify({
        questions: [
          {
            statement: "A document file must be served as an attachment.",
            conflictsWith: [id],
          },
        ],
      }),
    );
    const view = workspace.kibi(["signoff", "--questions", "questions.json"]);
    expect(view.status, view.stderr).toBe(0);
    expect(view.stdout).toContain(
      `Its code now: src/serve.ts: ${commit} "${SUBJECT}"`,
    );
  }, 300_000);

  test("a recorded contradiction names the commit wherever it is reported", () => {
    const reviewed = workspace.json(["review-firm-edit"], {
      reviews: [
        {
          requirementId: id,
          sourceFile: "src/serve.ts",
          symbol: "serveDocument",
          verdict: "contradicted",
          note: "The code sends an attachment.",
          statementVersion: firmEditStatementVersion(STATEMENT),
        },
      ],
    });
    const from = `current behaviour from ${commit} \\"${SUBJECT}\\"`;
    expect(JSON.stringify(reviewed)).toContain(from);

    const checked = workspace.kibi([
      "check",
      "--rules",
      "firm-requirement-contradicted",
    ]);
    expect(checked.stdout + checked.stderr).toContain(
      `current behaviour from ${commit} "${SUBJECT}"`,
    );

    const found = data("search", { query: "document file served inline" });
    expect(JSON.stringify(found)).toContain(from);
  }, 300_000);

});
